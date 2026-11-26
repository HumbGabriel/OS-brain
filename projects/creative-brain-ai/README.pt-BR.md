<p align="center">
  <img src="docs/assets/banner.svg" alt="Creative Brain AI — Your Second Brain. Your Creative Engine." width="100%">
</p>

<p align="center">
  <strong>Um sistema operacional criativo open source, movido a IA.</strong><br>
  Conhecimento, contexto criativo e produção de vídeo — local-first, num único ecossistema integrado.
</p>

<p align="center">
  <img alt="Licença: MIT" src="https://img.shields.io/badge/license-MIT-6D28D9?style=flat-square">
  <img alt="Node.js 20+" src="https://img.shields.io/badge/node-%3E%3D20-9333EA?style=flat-square">
  <img alt="Plataforma principal: Windows 11" src="https://img.shields.io/badge/platform-Windows%2011-A855F7?style=flat-square">
  <img alt="Estado: inicial" src="https://img.shields.io/badge/status-early%20%C2%B7%20v0.2-312044?style=flat-square">
</p>

<p align="center">
  <a href="README.md">English</a> · <b>Português (Brasil)</b> · Parte do ecossistema <a href="../../README.md">OS Brain</a>
</p>

---

## O que é

O Creative Brain AI é um **sistema operacional criativo** pessoal para quem aprende com vídeo e publica vídeo. Ele conecta três coisas que costumam viver em ferramentas separadas:

1. **Um segundo cérebro**: transforma os vídeos que você salva em insights estruturados e ligados à fonte, usando a compreensão de vídeo do Gemini.
2. **Um contexto criativo**: a descrição versionada da sua marca, audiência e estilo aprovado, com a origem de cada informação, para que a IA siga as *suas* decisões.
3. **Um motor criativo**: o **VIDEO EDITOR AI**, um pipeline local que transcreve, planeja, corta e legenda vídeos verticais curtos com FFmpeg.

Foi construído para ser **honesto e econômico**: uma chamada de API por lote, tetos de custo, nada de scraping, nada de sobrescrita silenciosa, e cada afirmação da IA separada de interpretações e ideias originais.

## Destaque — VIDEO EDITOR AI

O módulo de vídeo roda **inteiramente no seu computador** (sem upload, sem SaaS, sem chave de API):

| Etapa | Comando | O que faz |
|---|---|---|
| Inspeção | `npm run video:probe` | Relatório somente leitura: resolução, fps, codecs, prontidão para 9:16 |
| Transcrição | `npm run video:transcribe` | [faster-whisper](https://github.com/SYSTRAN/faster-whisper) local, com tempo por palavra |
| Plano | `npm run video:plan` | Plano de edição versionado (`edit-plan.vN.json` + `.md`), com cortes no silêncio real do áudio |
| Render | `npm run video:render` | Render no FFmpeg com transições suaves e zooms de ênfase; nunca sobrescreve |
| Legendas | `npm run video:captions` | Legendas animadas (ASS) com modos semânticos, revelação por palavra e presets; prévias curtas antes do render completo |

Entre **plano** e **render** existe uma revisão humana. Todo artefato é versionado e os vídeos de origem nunca são alterados.

## Arquitetura

<p align="center">
  <img src="docs/assets/architecture.svg" alt="Diagrama de arquitetura do Creative Brain AI" width="100%">
</p>

Detalhes: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Estado das funcionalidades

| Módulo | Estado | Observações |
|---|---|---|
| Resumo diário de playlist privada do YouTube | ✅ Funcional | OAuth somente leitura, deduplicação em SQLite, uma chamada Gemini por lote, relatório Markdown |
| Ingestão de vídeo avulso | ✅ Funcional | Saída JSON separando afirmações da fonte, interpretações e ideias; modos verificado e simples |
| VIDEO EDITOR AI (inspeção → legendas) | ✅ Funcional | Usado de ponta a ponta pelo autor num vídeo curto real, no Windows 11 |
| Creative Context Engine | ✅ Funcional | Validação e brief criativo (`npm run context:check`) |
| Gravação de notas no Obsidian | 🧩 Só biblioteca | Módulo testado (`src/obsidian.js`), ainda sem comando próprio |
| Agendamento (Hermes Agent) | ✅ Só Windows | Instalador PowerShell para execução diária às 20h |
| Máscara de pessoa (RVM) | 🧪 Protótipo | Opcional, fora do pipeline; o modelo não é distribuído (GPL-3.0) |

## Plataformas

| Plataforma | Estado |
|---|---|
| Windows 11 | **Principal.** Ambiente do autor, onde todos os fluxos foram usados. |
| Linux | A suíte automatizada de testes passa (Node.js 22 + FFmpeg, container Ubuntu). Fluxos de ponta a ponta **não** verificados. |
| macOS | **Não testado.** |

## Requisitos

- Node.js **20+**
- **FFmpeg / FFprobe** no `PATH` (ou `FFMPEG_PATH` / `FFPROBE_PATH`), para o módulo de vídeo
- **Python 3.12** + [`tools/transcribe/requirements.txt`](tools/transcribe/requirements.txt), para a transcrição
- **Chave da Gemini API**, só para o pipeline de conhecimento
- Projeto no Google Cloud com **YouTube Data API v3** e cliente OAuth do tipo Desktop, só para o resumo da playlist
- [Hermes Agent](https://github.com/NousResearch/hermes-agent), opcional, só para o agendamento

Cada módulo exige apenas os próprios requisitos.

## Instalação (Windows 11)

O Creative Brain AI fica no monorepo [OS Brain](../../README.md), em `projects/creative-brain-ai`. Todos os comandos abaixo rodam **dentro dessa pasta**.

```powershell
git clone https://github.com/HumbGabriel/OS-brain.git
cd OS-brain/projects/creative-brain-ai
npm install
Copy-Item .env.example .env      # depois edite o .env; nunca o versione
npm test                         # offline: sem rede e sem APIs pagas
```

**Transcrição (opcional).** Python 3.12 pelo [uv](https://docs.astral.sh/uv/), instalado sem venv (o Smart App Control do Windows bloqueia o Python de venvs):

```powershell
uv python install 3.12
# use o caminho completo do python.exe gerenciado pelo uv, ou defina TRANSCRIBE_PYTHON no .env
<python.exe> -m pip install --target tools/transcribe/site-packages -r tools/transcribe/requirements.txt
```

**Contexto criativo (opcional).** Comece pelos exemplos fictícios:

```powershell
Copy-Item context\examples\creator\*   context\creator\
Copy-Item context\examples\proposals\* context\proposals\
npm run context:check
```

Configuração de Google, YouTube, Gemini e agendamento, passo a passo: [docs/DAILY_DIGEST.pt-BR.md](docs/DAILY_DIGEST.pt-BR.md).

## Uso

**Edição de vídeo**

```powershell
npm run video:probe -- "C:\caminho\do\clip.mp4"
npm run video:transcribe -- "video-projects\meu-reel\work\clip.mp4" "video-projects\meu-reel\transcript"
npm run video:plan -- "video-projects\meu-reel"                     # corta pausas, mantém toda a fala
npm run video:render -- "video-projects\meu-reel" --plan edit-plan.v1.json --dry-run
npm run video:render -- "video-projects\meu-reel" --plan edit-plan.v1.json
npm run video:captions -- "video-projects\meu-reel" --plan edit-plan.v1.json --preset limpo --preview 0-8
npm run video:captions -- "video-projects\meu-reel" --plan edit-plan.v1.json --preset limpo --full
```

Guia completo: [docs/VIDEO_EDITOR.md](docs/VIDEO_EDITOR.md).

**Conhecimento**

```powershell
npm run run:dry                                                   # lista os vídeos da playlist, sem chamar o Gemini
npm run run                                                       # resumo diário → reports/latest.md
npm run ingest -- "https://www.youtube.com/watch?v=ID" --dry-run  # mostra o plano, sem chamar APIs
```

**Contexto criativo**

```powershell
npm run context:check
npm run context:check -- --brief roteiro
```

Guia: [docs/CONTEXT_ENGINE.md](docs/CONTEXT_ENGINE.md).

## Configuração

Tudo fica no `.env` (modelo: [`.env.example`](.env.example)). Controles de custo: `MAX_NEW_VIDEOS_PER_RUN` (≤ 10), `INITIAL_BACKFILL_COUNT`, `MAX_OUTPUT_TOKENS`, `MAX_VIDEO_SECONDS_PER_RUN`. Portabilidade: `FFMPEG_PATH`, `FFPROBE_PATH`, `TRANSCRIBE_PYTHON`, `CAPTIONS_FONTS_DIR`.

> **Limites e privacidade do Gemini.** O Google documenta a entrada por URL do YouTube como recurso em prévia, com limites diários e apenas para vídeos públicos. No nível gratuito, o conteúdo enviado pode ser usado para melhorar produtos do Google. Consulte os termos atuais antes de usar.

## Privacidade e segurança

- Segredos ficam só no `.env` e em `credentials/`, ambos ignorados pelo Git.
- Seu contexto criativo real, dados de audiência, vídeos, transcrições e relatórios ficam no seu computador (ignorados pelo Git). Só os exemplos fictícios são versionados.
- Ferramentas externas rodam via `execFile` com lista de argumentos (sem shell).
- A suíte de testes bloqueia todo acesso à rede.

Para reportar uma vulnerabilidade, veja [SECURITY.md](SECURITY.md).

## Roadmap

[docs/ROADMAP.md](docs/ROADMAP.md)

## Contribuição

Contribuições são bem-vindas. Leia o [CONTRIBUTING.md](CONTRIBUTING.md); as mudanças ficam no [CHANGELOG.md](CHANGELOG.md).

## Licença

[MIT](LICENSE). Componentes de terceiros e suas licenças: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
