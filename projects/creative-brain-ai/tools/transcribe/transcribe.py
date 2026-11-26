"""Transcrição local com faster-whisper (CPU, int8), com tempo por palavra.

Uso (normalmente via `npm run video:transcribe`):
    python transcribe.py ENTRADA SAIDA_DIR [--model small] [--language pt]

Gera em SAIDA_DIR:
    transcript.json  — segmentos e palavras com início/fim e confiança
    transcript.srt   — legendas por segmento, para revisão rápida
    transcript.txt   — texto corrido

Somente leitura sobre o vídeo de entrada. Nada é enviado para a internet; a única conexão
é o download do modelo na primeira execução (salvo em tools/transcribe/models).
"""
import argparse
import json
import os
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

HERE = Path(__file__).resolve().parent
MODELS_DIR = HERE / "models"
LOW_CONFIDENCE = 0.5
SAMPLE_RATE = 16000


def load_audio(ffmpeg: str, src: Path):
    """Extrai o áudio com o FFmpeg do sistema (sem shell) como PCM 16 kHz mono, direto para a memória.

    Evita o PyAV: o faster-whisper 1.2.x usa um parâmetro removido no PyAV 19.
    """
    import numpy as np

    cmd = [ffmpeg, "-nostdin", "-hide_banner", "-loglevel", "error", "-i", f"file:{src}",
           "-map", "0:a:0", "-ac", "1", "-ar", str(SAMPLE_RATE), "-f", "s16le", "-"]
    proc = subprocess.run(cmd, capture_output=True, shell=False, check=False)
    if proc.returncode != 0 or not proc.stdout:
        detail = proc.stderr.decode("utf-8", "replace").strip().splitlines()[-1:] or ["sem áudio?"]
        raise RuntimeError(f"FFmpeg não conseguiu extrair o áudio: {detail[0]}")
    return np.frombuffer(proc.stdout, dtype=np.int16).astype(np.float32) / 32768.0


def load_model(name: str, threads: int):
    from faster_whisper import WhisperModel

    common = dict(device="cpu", compute_type="int8", cpu_threads=threads, download_root=str(MODELS_DIR))
    try:
        return WhisperModel(name, local_files_only=True, **common)  # já baixado: não consulta a internet
    except Exception:
        print(f"Modelo '{name}' não está no disco; baixando uma única vez...", file=sys.stderr)
        return WhisperModel(name, **common)


def srt_time(seconds: float) -> str:
    ms = int(round(seconds * 1000))
    h, ms = divmod(ms, 3_600_000)
    m, ms = divmod(ms, 60_000)
    s, ms = divmod(ms, 1000)
    return f"{h:02}:{m:02}:{s:02},{ms:03}"


def main() -> int:
    parser = argparse.ArgumentParser(description="Transcrição local com faster-whisper")
    parser.add_argument("input")
    parser.add_argument("output_dir")
    parser.add_argument("--model", default="small")
    parser.add_argument("--language", default="pt")
    parser.add_argument("--threads", type=int, default=max(1, (os.cpu_count() or 4) // 2))
    parser.add_argument("--ffmpeg", required=True, help="caminho do ffmpeg.exe")
    args = parser.parse_args()

    src = Path(args.input).resolve()
    if not src.is_file():
        print(f"ERRO [FILE_NOT_FOUND]: {src}", file=sys.stderr)
        return 2
    out = Path(args.output_dir).resolve()
    out.mkdir(parents=True, exist_ok=True)
    targets = [out / "transcript.json", out / "transcript.srt", out / "transcript.txt"]
    existing = [t.name for t in targets if t.exists()]
    if existing:
        print(f"ERRO [OUTPUT_EXISTS]: já existe(m) {', '.join(existing)} em {out}. Nada foi sobrescrito.", file=sys.stderr)
        return 2

    print("Extraindo áudio com FFmpeg (16 kHz, mono)...", file=sys.stderr)
    audio = load_audio(args.ffmpeg, src)
    print(f"Carregando modelo '{args.model}' (int8, CPU, {args.threads} threads)...", file=sys.stderr)
    model = load_model(args.model, args.threads)

    started = time.time()
    segments_iter, info = model.transcribe(
        audio,
        language=args.language,
        word_timestamps=True,
        vad_filter=True,
        beam_size=5,
        condition_on_previous_text=False,  # reduz repetições/alucinações em pausas longas
    )

    segments = []
    for seg in segments_iter:
        words = [
            {"start": round(w.start, 3), "end": round(w.end, 3), "word": w.word.strip(), "probability": round(w.probability, 3)}
            for w in (seg.words or [])
        ]
        segments.append({
            "id": seg.id,
            "start": round(seg.start, 3),
            "end": round(seg.end, 3),
            "text": seg.text.strip(),
            "avg_logprob": round(seg.avg_logprob, 3),
            "no_speech_prob": round(seg.no_speech_prob, 3),
            "words": words,
        })
        print(f"  [{srt_time(seg.start)[:8]}] {seg.text.strip()[:80]}", file=sys.stderr)

    elapsed = time.time() - started
    all_words = [w for s in segments for w in s["words"]]
    low = [w for w in all_words if w["probability"] < LOW_CONFIDENCE]

    result = {
        "schema_version": 1,
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "source": {"path": str(src), "name": src.name},
        "engine": {"name": "faster-whisper", "model": args.model, "compute_type": "int8", "device": "cpu",
                   "vad_filter": True, "word_timestamps": True},
        "language": info.language,
        "language_probability": round(info.language_probability, 3),
        "audio_duration_seconds": round(info.duration, 3),
        "speech_duration_seconds": round(getattr(info, "duration_after_vad", info.duration), 3),
        "processing_seconds": round(elapsed, 1),
        "stats": {"segments": len(segments), "words": len(all_words), "low_confidence_words": len(low),
                  "low_confidence_threshold": LOW_CONFIDENCE},
        "review_required": True,
        "segments": segments,
    }

    targets[0].write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    srt = []
    for i, s in enumerate(segments, 1):
        srt += [str(i), f"{srt_time(s['start'])} --> {srt_time(s['end'])}", s["text"], ""]
    targets[1].write_text("\n".join(srt), encoding="utf-8")
    targets[2].write_text("\n".join(s["text"] for s in segments) + "\n", encoding="utf-8")

    print(json.dumps({k: result[k] for k in ("language", "audio_duration_seconds", "processing_seconds", "stats")},
                     ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
