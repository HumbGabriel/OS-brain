# VIDEO EDITOR AI

> **EN** below · **PT** [mais abaixo](#português)

A local, versioned pipeline for short-form vertical video (9:16, 1080×1920). No upload, no API key. FFmpeg does the media work; Node.js orchestrates; faster-whisper transcribes on your CPU.

## Pipeline

```
raw video ─► probe ─► working copy (work/) ─► transcribe ─► plan ─► human review ─► render ─► captions
```

| Step | Command | Writes | Guarantees |
|---|---|---|---|
| Probe | `npm run video:probe -- "clip.mp4" [--json]` | nothing | Read-only; reports resolution, fps, codecs, audio and whether 9:16 adaptation is needed |
| Working copy | manual FFmpeg step (see below) | `work/<file>.mp4` | Source file untouched |
| Transcribe | `npm run video:transcribe -- "work/clip.mp4" "transcript" [--model small]` | `transcript.json`, `.srt`, `.txt` | Word-level timestamps and confidence; runs offline after the first model download |
| Plan | `npm run video:plan -- "video-projects/NAME" [--keep "0-5.1,18.3-46.5"] [--from-plan edit-plan.vN.json] [--dry-run]` | `edit-plan.vN.json` + `.md` | Always a **new** version; cuts pauses on the real audio silence |
| Render | `npm run video:render -- "video-projects/NAME" --plan edit-plan.vN.json [--dry-run]` | `renders/*.mp4` | FFmpeg `-n` (never overwrites); soft transitions; punch-in zooms |
| Captions | `npm run video:captions -- "video-projects/NAME" --plan edit-plan.vN.json --preset NAME [--preview 0-8 \| --full] [--dry-run]` | `captions/*.json`, `*.ass`, `previews/` | Burned onto the caption-free base render in a second pass; base render never modified |

### Project folder

```
video-projects/NAME/          (git-ignored)
├── work/          exactly one working copy, 1080×1920 SDR
├── transcript/    transcript.json / .srt / .txt
├── edit-plan.v1.json, edit-plan.v1.md, …
├── renders/
└── captions/      versioned specs, .ass files and previews/
```

The working copy is currently created by hand. An example for a phone clip that is already 9:16:

```powershell
ffmpeg -i "IMG_0001.MOV" -vf "scale=1080:1920:flags=lanczos,format=yuv420p" -r 30 -c:v libx264 -crf 18 -c:a aac "video-projects\NAME\work\clip_1080x1920_30fps.mp4"
```

HDR sources (common on recent phones) need tone mapping to SDR; adapt the filter to your footage.

### Default editing rules

From `PLAN_DEFAULTS` in `src/video/plan.js`: silence detection at −38 dB, pauses ≥ 0.35 s removed, 0.1 s transitions inside a segment and 0.2 s between segments, no burned-in titles, captions disabled in the base render.

### Motion captions

- Three semantic modes: `conversacao` (conversation), `enfase` (emphasis), `impacto` (impact).
- Entries: `fade`, `slide-up`, `pop`, `zoom-in`. Exits: `fade`, `none`.
- Scale animation only on the whole block; the active word and reveal use only colour/alpha, which avoids reflow jitter.
- Words are mapped to the final video by largest overlap and never reordered.
- Presets live in `src/video/captions/presets/*.json` and are validated on load.

### Fonts

The bundled presets use **Segoe UI Black**, which ships with Windows and is **not** distributed by this project. Each preset lists free alternatives in `font.fallbacks` (Inter Black, Montserrat Black, DejaVu Sans). An alternative is used only when the primary font file is missing, and the command prints a warning. Font search:

- `CAPTIONS_FONTS_DIR` if set;
- Windows: `%WINDIR%\Fonts`;
- macOS / Linux: system and user font folders (searched recursively).

### Python for transcription

`TRANSCRIBE_PYTHON` if set; on Windows the uv-managed Python 3.12 in `%APPDATA%\uv\python`; elsewhere the uv Python 3.12 in `~/.local/share/uv/python`, or `python3` on `PATH`. Dependencies: [`tools/transcribe/requirements.txt`](../tools/transcribe/requirements.txt).

### Security

FFmpeg and FFprobe run with `execFile`, argument arrays and `shell: false`. Inputs are passed as `file:` + absolute path so file names cannot be read as options or protocols.

### RVM matte (prototype)

`tools/matte/matte.py` creates a person mask with Robust Video Matting via onnxruntime. It is **not** part of the pipeline, has no npm command and its model (GPL-3.0) is not distributed. See [`tools/matte/models/PROVENANCE.json`](../tools/matte/models/PROVENANCE.json) and [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).

---

## Português

Pipeline local e versionado para vídeos verticais curtos (9:16, 1080×1920). Sem upload e sem chave de API. O FFmpeg faz o trabalho de mídia, o Node.js orquestra e o faster-whisper transcreve na sua CPU.

**Fluxo:** vídeo bruto → `video:probe` → cópia de trabalho em `work/` (passo manual com FFmpeg, exemplo acima) → `video:transcribe` → `video:plan` → **revisão humana** → `video:render` → `video:captions`.

**Garantias:**
- `video:probe` é somente leitura.
- `video:plan` sempre cria uma nova versão.
- `video:render` nunca sobrescreve.
- As legendas são queimadas num segundo passo, sobre o render base sem texto, que nunca é alterado.
- Faça prévias de 1 a 10 s (`--preview`) antes do render completo (`--full`).

**Padrões de edição:**
- Silêncio detectado a −38 dB.
- Pausas a partir de 0,35 s são cortadas.
- Transições de 0,1 s dentro de um trecho e de 0,2 s entre trechos.
- Sem títulos queimados.

**Fontes:** os presets usam Segoe UI Black (do Windows, não distribuída). Se ela faltar, o comando avisa e usa a primeira alternativa livre de `font.fallbacks`. `CAPTIONS_FONTS_DIR` muda a pasta de busca.

**Python:** `TRANSCRIBE_PYTHON`; no Windows, o Python 3.12 do uv; em outros sistemas, o do uv ou o `python3` do PATH.

**RVM:** protótipo opcional, fora do pipeline, com modelo GPL-3.0 não distribuído.
