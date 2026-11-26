# Third-party notices

Creative Brain AI is released under the [MIT License](LICENSE). It **uses** but does **not bundle** the components below. Everything is installed by the user from its official source (`npm install`, `pip install`, model downloads, system packages). License information was taken from `package-lock.json`, PyPI metadata and the model cards at the time of writing. Always check the upstream project for the authoritative terms.

## Node.js dependencies (installed by `npm install`)

| Package | Version (lockfile) | License |
|---|---|---|
| better-sqlite3 | 12.11.1 | MIT |
| dotenv | 17.4.2 | BSD-2-Clause |
| googleapis | 160.0.0 | Apache-2.0 |

The 127 packages in `package-lock.json` (direct and transitive) use permissive licenses: MIT, ISC, Apache-2.0, BSD-2-Clause, BSD-3-Clause, BlueOak-1.0.0, and dual licenses that include MIT (`MIT OR WTFPL`, `BSD-2-Clause OR MIT OR Apache-2.0`). No copyleft license was found.

## Python packages (optional; `tools/*/requirements.txt`)

| Package | Version | License | Used by |
|---|---|---|---|
| faster-whisper | 1.2.1 | MIT | transcription |
| ctranslate2 | 4.9.0 | MIT | transcription (dependency) |
| numpy | 2.5.5 | BSD-3-Clause (with bundled 0BSD / MIT / Zlib / CC0-1.0 parts) | transcription, matte |
| av (PyAV) | 19.0.2 | BSD-3-Clause | transcription (dependency of faster-whisper) |
| tokenizers | 0.23.3 | Apache-2.0 | transcription (dependency) |
| huggingface-hub | 2.4.0 | Apache-2.0 | model download |
| onnxruntime | 1.32.0 | MIT | RVM matte prototype |

PyAV binary wheels ship their own FFmpeg libraries under FFmpeg's licenses. They are installed on the user's machine and not redistributed by this project.

## Models (downloaded by the user; not included in this repository)

| Model | License | Notes |
|---|---|---|
| `Systran/faster-whisper-small` | MIT | CTranslate2 conversion of `openai/whisper-small`. Downloaded on the first transcription into `tools/transcribe/models/` (git-ignored). |
| Robust Video Matting `rvm_mobilenetv3_fp32.onnx` (ByteDance; Lin, Yang, Saleemi, Sengupta) | **GPL-3.0** (repository license; no separate weights license found) | **Optional prototype only.** Not distributed and not used by any npm command. `tools/matte/matte.py` is original code that loads the model through onnxruntime and contains no RVM source code. Provenance and SHA-256: `tools/matte/models/PROVENANCE.json`. Integrating RVM into the main pipeline or redistributing the model requires a separate GPL-3.0 review. |

## External programs (installed by the user)

- **FFmpeg / FFprobe** — called as separate processes. License depends on the build: LGPL-2.1+, or GPL when built with GPL components. Not bundled.
- **uv** (Astral) — optional, used to install Python 3.12 on Windows.
- **Hermes Agent** (Nous Research) — optional scheduler. See its repository for license and terms.

## Fonts

- **Segoe UI Black** (Microsoft) — referenced by name in the bundled caption presets. It ships with Windows, is **proprietary** and is **not distributed** by this project.
- **Inter**, **Montserrat** (SIL Open Font License 1.1) and **DejaVu Sans** (Bitstream Vera–derived free license) — referenced only as optional fallbacks in `font.fallbacks`. They are not distributed; install them from their official sources if needed.

## Online services (optional, subject to their own terms)

- **Google Gemini API** — knowledge pipeline. The free tier may use submitted content to improve Google products.
- **YouTube Data API v3** — playlist reading and optional metadata verification, subject to the YouTube API Services Terms of Service.
