# Architecture

> **EN** below · **PT** [mais abaixo](#português)

<p align="center"><img src="assets/architecture.svg" alt="Architecture diagram" width="100%"></p>

## Principles

- **Local-first.** Media, transcripts, reports, creative context and credentials stay on the machine. Only the knowledge pipeline calls external APIs (Gemini, YouTube Data API).
- **Independent modules.** `src/video/` does not import `config.js`, `ingest.js` or `obsidian.js`; the knowledge pipeline does not depend on FFmpeg. Each module has its own requirements.
- **Frugal AI.** One Gemini interaction per batch (≤ 10 public video URLs), `store: false`, hard ceilings on videos, tokens and video seconds per run. No call when there is nothing to process.
- **Never destroy.** Notes are created with `wx`, renders with FFmpeg `-n`, plans and captions are always new versions, source videos are read-only.
- **Honest output.** Ingest results separate `source_claims`, `ai_interpretations` and `creative_ideas`; unverified metadata is marked as such.
- **No shell.** External tools run through `execFile` / `spawn` with argument arrays and `shell: false`.

## Modules

| Module | Entry points | Storage | External |
|---|---|---|---|
| Daily digest | `src/run.js` (`npm run run`, `run:dry`) | `data/*.sqlite`, `reports/` | YouTube Data API (OAuth), Gemini |
| Single-video ingest | `src/ingest-cli.js` (`npm run ingest`) | stdout (JSON) | Gemini; YouTube Data API in verified mode |
| Obsidian writer | `src/obsidian.js`, `src/note-templates.js` (library) | your vault folder `CREATIVE BRAIN/01 – 06` | — |
| Creative Context Engine | `src/context/` (`npm run context:check`) | `context/` | — |
| VIDEO EDITOR AI | `src/video/` (`npm run video:*`), `tools/transcribe/` | `video-projects/` | — (model download on first transcription) |
| Scheduling | `scripts/*.ps1` | Hermes local cron | — |
| RVM matte | `tools/matte/` (prototype) | — | — |

## Data flow — daily digest

1. Read the private playlist with OAuth `youtube.readonly`.
2. Keep only **public** videos that are not yet in SQLite. The first run is limited to `INITIAL_BACKFILL_COUNT`.
3. Enforce `MAX_NEW_VIDEOS_PER_RUN` and `MAX_VIDEO_SECONDS_PER_RUN`.
4. Make one Gemini interaction with all selected URLs.
5. Write `reports/YYYY-MM-DD.md` and `reports/latest.md`, and record model and token usage.
6. On error (HTTP 429/5xx, empty output), nothing is marked as processed.

## Obsidian layout (library)

Notes go only inside the configured `CREATIVE BRAIN` folder: `01 - Fontes`, `02 - Conhecimento`, `03 - Conexões`, `04 - Ideias de Conteúdo`, `05 - Roteiros`, `06 - Publicados`. Paths with `..`, absolute paths and links or junctions that point outside are rejected. Names that differ only in letter case are treated as duplicates on every OS, so a vault stays compatible with Windows.

## Testing

`node --test` with no network. CLI tests preload `test/helpers/block-network.mjs`. FFmpeg integration tests use synthetic videos and are skipped when FFmpeg is missing. Context tests use only `context/examples/`.

---

## Português

**Princípios:**
- **Local-first.** Só o pipeline de conhecimento chama APIs externas.
- **Módulos independentes.** O editor de vídeo não importa os módulos de conhecimento.
- **IA econômica.** Uma interação Gemini por lote, `store: false` e tetos de custo.
- **Nada é destruído.** `wx` nas notas, `-n` no FFmpeg, versões novas de planos e legendas, vídeos de origem somente leitura.
- **Saída honesta.** Afirmações da fonte, interpretações e ideias ficam separadas.
- **Sem shell.**

**Módulos:**
- Resumo diário (`npm run run`)
- Ingestão de vídeo avulso (`npm run ingest`, saída em JSON)
- Gravação no Obsidian (biblioteca, ainda sem comando)
- Creative Context Engine (`npm run context:check`)
- VIDEO EDITOR AI (`npm run video:*`)
- Agendamento Hermes (PowerShell)
- Máscara RVM (protótipo)

**Fluxo do resumo diário:**
1. Lê a playlist privada.
2. Filtra os vídeos públicos ainda não processados.
3. Aplica os tetos de quantidade e duração.
4. Faz uma única chamada ao Gemini.
5. Gera o relatório em `reports/`.
6. Em caso de erro, nada é marcado como processado.

**Testes:** offline, com a rede bloqueada. A integração com FFmpeg usa vídeos sintéticos. Os testes de contexto usam só os exemplos fictícios.
