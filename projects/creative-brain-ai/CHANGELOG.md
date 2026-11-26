# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased] — preparation for open-source release

### Added
- `context/examples/`: a fictitious creator context (identity, preferences, audience snapshot, palette proposal), used by tests and as a template.
- Portable font lookup for captions: `CAPTIONS_FONTS_DIR`, OS-specific default folders, and `font.fallbacks` with free fonts in every preset. Windows output is unchanged when the primary font is installed.
- Portable Python lookup for transcription on macOS/Linux (uv Python 3.12 or `python3`). Windows still uses the uv-managed Python unless `TRANSCRIBE_PYTHON` is set.
- `tools/transcribe/requirements.txt` and `tools/matte/requirements.txt`.
- `test/video/portability.test.js`.
- Documentation: English and Portuguese READMEs, architecture diagram, guides for VIDEO EDITOR AI and the Creative Context Engine, roadmap, SECURITY, CONTRIBUTING, THIRD_PARTY_NOTICES, MIT LICENSE.

### Changed
- Moved into the [OS Brain](../../README.md) monorepo at `projects/creative-brain-ai`; installation instructions updated.
- Project identity renamed from `daily-insights-ai` to **Creative Brain AI** (`creative-brain-ai`); the package stays `private: true`.
- The Obsidian writer treats file names that differ only in letter case as duplicates on every OS, as Windows and Obsidian already did.
- Context tests now use only fictitious data instead of the creator's real context.
- `.gitignore` covers the real creative context, databases, media files, ONNX models and editor/OS files.
- `.env.example` no longer contains a personal path and documents `TRANSCRIBE_PYTHON` and `CAPTIONS_FONTS_DIR`.
- The original setup guide moved to `docs/DAILY_DIGEST.pt-BR.md`; the remote `iex (irm …)` install command was replaced by a link to the official Hermes Agent instructions.

## [0.2.0] — before open-source preparation

State of the project before this changelog: daily playlist digest, single-video ingest, Obsidian writer library, Creative Context Engine, VIDEO EDITOR AI (probe, transcribe, plan, render, motion captions) and the RVM matte prototype.
