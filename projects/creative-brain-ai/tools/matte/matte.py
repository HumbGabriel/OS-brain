"""Máscara de pessoa com Robust Video Matting (RVM, GPL-3.0) via onnxruntime em CPU.

Protótipo EDITORIAL CINEMÁTICO: processa UM trecho curto; não é o modo automático para vídeos inteiros.

Uso:
    python matte.py ENTRADA SAIDA_MASCARA.mkv ESTATISTICAS.json --ffmpeg CAMINHO [--downsample 0.25]

- Lê quadros pelo FFmpeg (rawvideo, sem shell) e grava a máscara (alpha 0–255) em FFV1 cinza, sem perdas.
- O vídeo de entrada nunca é alterado; a saída não sobrescreve arquivos existentes.
- Estatísticas: cobertura por quadro, estabilidade temporal da borda, maciez da borda, tempo e memória.
"""
import argparse
import ctypes
import json
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import onnxruntime as ort

HERE = Path(__file__).resolve().parent
MODEL = HERE / "models" / "rvm_mobilenetv3_fp32.onnx"


def peak_memory_mb() -> float:
    """Pico de memória do processo (Windows, psapi). Retorna -1 se indisponível."""
    try:
        class PMC(ctypes.Structure):
            _fields_ = [("cb", ctypes.c_ulong), ("PageFaultCount", ctypes.c_ulong), ("PeakWorkingSetSize", ctypes.c_size_t),
                        ("WorkingSetSize", ctypes.c_size_t), ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
                        ("QuotaPagedPoolUsage", ctypes.c_size_t), ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
                        ("QuotaNonPagedPoolUsage", ctypes.c_size_t), ("PagefileUsage", ctypes.c_size_t),
                        ("PeakPagefileUsage", ctypes.c_size_t)]
        pmc = PMC()
        pmc.cb = ctypes.sizeof(PMC)
        k32 = ctypes.windll.kernel32
        k32.GetCurrentProcess.restype = ctypes.c_void_p
        k32.K32GetProcessMemoryInfo.argtypes = [ctypes.c_void_p, ctypes.POINTER(PMC), ctypes.c_ulong]
        if not k32.K32GetProcessMemoryInfo(k32.GetCurrentProcess(), ctypes.byref(pmc), pmc.cb):
            return -1.0
        return round(pmc.PeakWorkingSetSize / 1024 / 1024, 1)
    except Exception:
        return -1.0


def probe_size(ffmpeg: str, src: Path):
    ffprobe = str(Path(ffmpeg).with_name("ffprobe.exe" if ffmpeg.lower().endswith(".exe") else "ffprobe"))
    out = subprocess.run([ffprobe, "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate",
                          "-of", "json", f"file:{src}"], capture_output=True, shell=False, check=True)
    s = json.loads(out.stdout)["streams"][0]
    return s["width"], s["height"], s["r_frame_rate"]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("input")
    ap.add_argument("mask_out")
    ap.add_argument("stats_out")
    ap.add_argument("--ffmpeg", required=True)
    ap.add_argument("--downsample", type=float, default=0.25)
    ap.add_argument("--threads", type=int, default=8)
    a = ap.parse_args()

    src = Path(a.input).resolve()
    mask_out = Path(a.mask_out).resolve()
    stats_out = Path(a.stats_out).resolve()
    for p in (mask_out, stats_out):
        if p.exists():
            print(f"ERRO [OUTPUT_EXISTS]: {p} já existe; nada foi sobrescrito.", file=sys.stderr)
            return 2

    w, h, rate = probe_size(a.ffmpeg, src)
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = a.threads
    t0 = time.time()
    sess = ort.InferenceSession(str(MODEL), sess_options=opts, providers=["CPUExecutionProvider"])
    load_s = time.time() - t0

    reader = subprocess.Popen([a.ffmpeg, "-nostdin", "-v", "error", "-i", f"file:{src}", "-map", "0:v:0",
                               "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE, shell=False)
    writer = subprocess.Popen([a.ffmpeg, "-nostdin", "-v", "error", "-n", "-f", "rawvideo", "-pix_fmt", "gray",
                               "-s", f"{w}x{h}", "-r", rate, "-i", "-", "-c:v", "ffv1", "-pix_fmt", "gray",
                               f"file:{mask_out}"], stdin=subprocess.PIPE, shell=False)

    rec = [np.zeros([1, 1, 1, 1], np.float32)] * 4
    dr = np.array([a.downsample], np.float32)
    frame_bytes = w * h * 3
    coverage, edge_soft, temporal = [], [], []
    prev = None
    n = 0
    t1 = time.time()
    while True:
        buf = reader.stdout.read(frame_bytes)
        if len(buf) < frame_bytes:
            break
        img = np.frombuffer(buf, np.uint8).reshape(h, w, 3).astype(np.float32) / 255.0
        src_t = img.transpose(2, 0, 1)[None]
        _, pha, *rec = sess.run(None, {"src": src_t, "r1i": rec[0], "r2i": rec[1], "r3i": rec[2], "r4i": rec[3], "downsample_ratio": dr})
        alpha = pha[0, 0]
        coverage.append(float((alpha > 0.5).mean()))
        edge = (alpha > 0.05) & (alpha < 0.95)
        edge_soft.append(float(edge.mean()))
        if prev is not None:
            band = edge | ((prev > 0.05) & (prev < 0.95))
            temporal.append(float(np.abs(alpha - prev)[band].mean()) if band.any() else 0.0)
        prev = alpha
        writer.stdin.write((np.clip(alpha, 0, 1) * 255 + 0.5).astype(np.uint8).tobytes())
        n += 1
    infer_s = time.time() - t1
    reader.stdout.close()
    reader.wait()
    writer.stdin.close()
    writer.wait()
    if writer.returncode != 0 or n == 0:
        print("ERRO: falha ao gravar a máscara.", file=sys.stderr)
        return 1

    stats = {
        "model": MODEL.name, "license": "GPL-3.0 (RVM)", "input": src.name, "frames": n, "size": [w, h],
        "downsample_ratio": a.downsample, "threads": a.threads,
        "timing_s": {"model_load": round(load_s, 2), "inference_total": round(infer_s, 2), "per_frame_ms": round(infer_s / n * 1000, 1)},
        "peak_memory_mb": peak_memory_mb(),
        "coverage_percent": {"mean": round(100 * float(np.mean(coverage)), 1), "min": round(100 * min(coverage), 1), "max": round(100 * max(coverage), 1)},
        "edge_soft_percent_mean": round(100 * float(np.mean(edge_soft)), 2),
        "temporal_edge_change": {"mean": round(float(np.mean(temporal)), 4) if temporal else 0, "p95": round(float(np.percentile(temporal, 95)), 4) if temporal else 0},
        "per_frame_coverage": [round(c, 4) for c in coverage]
    }
    stats_out.write_text(json.dumps(stats, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({k: v for k, v in stats.items() if k != "per_frame_coverage"}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
