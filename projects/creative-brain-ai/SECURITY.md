# Security Policy · Política de segurança

## Reporting a vulnerability · Reportar uma vulnerabilidade

**EN** — Please **do not open a public issue** for security problems. Use GitHub's private vulnerability reporting ("Security" tab → "Report a vulnerability") on this repository. Include steps to reproduce and the affected version. You will get an acknowledgement as soon as possible; this is a small, volunteer-maintained project.

**PT** — **Não abra issue pública** para problemas de segurança. Use o reporte privado de vulnerabilidades do GitHub (aba "Security" → "Report a vulnerability") neste repositório, com os passos para reproduzir e a versão afetada.

## Supported versions

Only the latest version on the default branch receives fixes.

## How the project protects your data

- **Secrets** (`GEMINI_API_KEY`, `YOUTUBE_API_KEY`, OAuth client and token) live only in `.env` and `credentials/`, both git-ignored. Error messages pass through `src/safe-error.js`, which redacts keys and tokens.
- **Private data** — creative context (`context/creator`, `context/audience`, `context/proposals`), videos (`video-projects/`), databases, reports and logs — is git-ignored. Only fictitious examples are versioned.
- **No shell execution.** FFmpeg, FFprobe and Python run through `execFile` / `spawn` with argument arrays and `shell: false`; media inputs use the `file:` protocol prefix.
- **Filesystem safety.** The Obsidian writer refuses paths outside its folder (including `..`, absolute paths and links/junctions) and never overwrites files.
- **Gemini calls** use `store: false`. The free tier of the Gemini API may use submitted content to improve Google products; review Google's terms.
- **Tests** run with the network blocked.

## If you leaked a key · Se você vazou uma chave

1. Revoke or rotate it immediately (Google AI Studio for Gemini, Google Cloud Console for OAuth / API keys).
2. Removing the file in a new commit is **not** enough: the key stays in Git history. Rotate first, then clean the history if needed.

**PT:** revogue ou gire a chave imediatamente. Apagar o arquivo num commit novo não remove a chave do histórico do Git.

## Known false positives for secret scanners

`test/ingest.test.js` contains **fake** API-key-shaped strings, used to prove that `redactSecrets` hides keys, and a URL with fake inline credentials, used to prove that it is rejected. `tools/matte/models/PROVENANCE.json` contains a public SHA-256 hash. None of them is a credential.
