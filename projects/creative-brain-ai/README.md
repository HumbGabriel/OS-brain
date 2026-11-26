<p align="center">
  <img src="docs/assets/banner.svg" alt="Creative Brain AI — Your Second Brain. Your Creative Engine." width="100%">
</p>

<p align="center">
  <strong>An open-source AI-powered creative operating system.</strong><br>
  Knowledge, creative context and video production — local-first, in one integrated toolkit.
</p>

<p align="center">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-6D28D9?style=flat-square">
  <img alt="Node.js 20+" src="https://img.shields.io/badge/node-%3E%3D20-9333EA?style=flat-square">
  <img alt="Primary platform: Windows 11" src="https://img.shields.io/badge/platform-Windows%2011-A855F7?style=flat-square">
  <img alt="Status: early" src="https://img.shields.io/badge/status-early%20%C2%B7%20v0.2-312044?style=flat-square">
</p>

<p align="center">
  <b>English</b> · <a href="README.pt-BR.md">Português (Brasil)</a> · Part of the <a href="../../README.md">OS Brain</a> ecosystem
</p>

---

## What it is

Creative Brain AI is a personal **creative operating system** for people who learn from video and publish video. It connects three things that usually live in separate tools:

1. **A second brain** — turns the videos you save into structured, source-linked insights using Gemini video understanding.
2. **A creative context** — a versioned, provenance-tagged description of your brand, audience and approved style, so AI assistance stays consistent with *your* decisions.
3. **A creative engine** — the **VIDEO EDITOR AI**, a local pipeline that transcribes, plans, cuts and captions short-form vertical video with FFmpeg.

It is built to be **honest and frugal**: one API call per batch, hard cost ceilings, no scraping, no silent overwrites, and every AI claim kept separate from interpretation and original ideas.

## Highlight — VIDEO EDITOR AI

The video module runs **entirely on your machine** (no upload, no SaaS, no API key):

| Step | Command | What it does |
|---|---|---|
| Probe | `npm run video:probe` | Read-only report: resolution, fps, codecs, 9:16 readiness |
| Transcribe | `npm run video:transcribe` | Local [faster-whisper](https://github.com/SYSTRAN/faster-whisper) with word-level timestamps |
| Plan | `npm run video:plan` | Versioned edit plan (`edit-plan.vN.json` + `.md`) with cuts on real audio silence |
| Render | `npm run video:render` | FFmpeg render with soft transitions and punch-in zooms; never overwrites |
| Captions | `npm run video:captions` | Motion captions (ASS) with semantic modes, word reveal and presets; short previews before a full render |

A human review step sits between **plan** and **render**. Every artifact is versioned and source videos are never modified.

## Architecture

<p align="center">
  <img src="docs/assets/architecture.svg" alt="Creative Brain AI architecture diagram" width="100%">
</p>

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Feature status

| Module | Status | Notes |
|---|---|---|
| Daily digest of a private YouTube playlist | ✅ Working | OAuth read-only, SQLite deduplication, one Gemini call per batch, Markdown report |
| Single-video ingest | ✅ Working | JSON output separating source claims, AI interpretations and creative ideas; verified and simple modes |
| VIDEO EDITOR AI (probe → captions) | ✅ Working | Used end-to-end on a real short-form video by the author on Windows 11 |
| Creative Context Engine | ✅ Working | Validation and creative brief (`npm run context:check`) |
| Obsidian note writer | 🧩 Library only | Tested module (`src/obsidian.js`); not yet wired to a command |
| Scheduling (Hermes Agent) | ✅ Windows only | PowerShell installer for a daily 20:00 run |
| RVM person matte | 🧪 Prototype | Optional, not part of the pipeline; model not distributed (GPL-3.0) |

## Platform support

| Platform | Status |
|---|---|
| Windows 11 | **Primary.** The author's environment, where every workflow has been used. |
| Linux | The automated test suite passes (Node.js 22 + FFmpeg, Ubuntu container). End-to-end workflows **not** verified. |
| macOS | **Not tested.** |

## Requirements

- Node.js **20+**
- **FFmpeg / FFprobe** on `PATH` (or `FFMPEG_PATH` / `FFPROBE_PATH`) — video module
- **Python 3.12** + [`tools/transcribe/requirements.txt`](tools/transcribe/requirements.txt) — transcription
- A **Gemini API key** — knowledge pipeline only
- A Google Cloud project with **YouTube Data API v3** and a Desktop OAuth client — playlist digest only
- [Hermes Agent](https://github.com/NousResearch/hermes-agent) — optional, scheduling only

Each module needs only its own requirements.

## Installation (Windows 11)

Creative Brain AI lives in the [OS Brain](../../README.md) monorepo at `projects/creative-brain-ai`. Every command below runs **inside that folder**.

```powershell
git clone https://github.com/HumbGabriel/OS-brain.git
cd OS-brain/projects/creative-brain-ai
npm install
Copy-Item .env.example .env      # then edit .env — never commit it
npm test                         # offline: no network, no paid APIs
```

**Transcription (optional).** Python 3.12 via [uv](https://docs.astral.sh/uv/), installed without a venv (Windows Smart App Control blocks venv interpreters):

```powershell
uv python install 3.12
# use the full path of the uv-managed python.exe, or set TRANSCRIBE_PYTHON in .env
<python.exe> -m pip install --target tools/transcribe/site-packages -r tools/transcribe/requirements.txt
```

**Creative context (optional).** Start from the fictitious examples:

```powershell
Copy-Item context\examples\creator\*   context\creator\
Copy-Item context\examples\proposals\* context\proposals\
npm run context:check
```

Google / YouTube / Gemini setup and scheduling: [docs/DAILY_DIGEST.pt-BR.md](docs/DAILY_DIGEST.pt-BR.md) (Portuguese).

## Usage

**Video editing**

```powershell
npm run video:probe -- "C:\path\to\clip.mp4"
npm run video:transcribe -- "video-projects\my-reel\work\clip.mp4" "video-projects\my-reel\transcript"
npm run video:plan -- "video-projects\my-reel"                      # cuts pauses, keeps all speech
npm run video:render -- "video-projects\my-reel" --plan edit-plan.v1.json --dry-run
npm run video:render -- "video-projects\my-reel" --plan edit-plan.v1.json
npm run video:captions -- "video-projects\my-reel" --plan edit-plan.v1.json --preset limpo --preview 0-8
npm run video:captions -- "video-projects\my-reel" --plan edit-plan.v1.json --preset limpo --full
```

Full guide: [docs/VIDEO_EDITOR.md](docs/VIDEO_EDITOR.md).

**Knowledge**

```powershell
npm run run:dry                                                   # lists playlist videos, no Gemini call
npm run run                                                       # daily digest → reports/latest.md
npm run ingest -- "https://www.youtube.com/watch?v=ID" --dry-run  # shows the plan, no API calls
```

**Creative context**

```powershell
npm run context:check
npm run context:check -- --brief roteiro
```

Guide: [docs/CONTEXT_ENGINE.md](docs/CONTEXT_ENGINE.md).

## Configuration

All settings live in `.env` (template: [`.env.example`](.env.example)). Cost controls: `MAX_NEW_VIDEOS_PER_RUN` (≤ 10), `INITIAL_BACKFILL_COUNT`, `MAX_OUTPUT_TOKENS`, `MAX_VIDEO_SECONDS_PER_RUN`. Portability: `FFMPEG_PATH`, `FFPROBE_PATH`, `TRANSCRIBE_PYTHON`, `CAPTIONS_FONTS_DIR`.

> **Gemini limits and privacy.** Google documents YouTube URL input as a preview feature with daily limits, accepting public videos only. On the free tier, submitted content may be used to improve Google products. Check Google's current terms before use.

## Privacy and security

- Secrets live only in `.env` and `credentials/`, both git-ignored.
- Your real creative context, audience data, videos, transcripts and reports stay on your machine (git-ignored). Only fictitious examples are versioned.
- External tools run through `execFile` with argument lists (no shell).
- The test suite blocks all network access.

To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Project layout

```
creative-brain-ai/
├── src/
│   ├── run.js, ingest*.js, gemini.js, youtube*.js, db.js   # knowledge pipeline
│   ├── obsidian.js, note-templates.js                      # Obsidian writer (library)
│   ├── context/                                            # Creative Context Engine
│   └── video/                                              # VIDEO EDITOR AI (+ captions engine and presets)
├── tools/
│   ├── transcribe/      # faster-whisper script + requirements.txt
│   └── matte/           # RVM prototype (optional, model not included)
├── context/examples/    # fictitious creative context
├── scripts/             # Hermes scheduling (PowerShell)
├── test/                # node:test, offline
└── docs/                # architecture, guides, roadmap, assets
```

## Roadmap

[docs/ROADMAP.md](docs/ROADMAP.md)

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first; changes are tracked in [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE). Third-party components and their licenses: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
