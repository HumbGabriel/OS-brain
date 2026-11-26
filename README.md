<p align="center">
  <img src="docs/assets/os-brain-banner.svg" alt="OS Brain — AI-powered operating systems, built in the open." width="100%">
</p>

<p align="center">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-6D28D9?style=flat-square">
  <img alt="Monorepo" src="https://img.shields.io/badge/repo-monorepo-9333EA?style=flat-square">
  <img alt="Primary platform: Windows 11" src="https://img.shields.io/badge/platform-Windows%2011-A855F7?style=flat-square">
  <img alt="Projects: 1 available, 2 planned" src="https://img.shields.io/badge/projects-1%20available%20%C2%B7%202%20planned-312044?style=flat-square">
</p>

<p align="center">
  <a href="#english">English</a> · <a href="#português">Português (Brasil)</a>
</p>

---

## English

**OS Brain** is an open-source ecosystem of AI-powered operating systems, developed as a single monorepo. Each project is independent (its own dependencies, configuration, tests and documentation), and all of them share the same principles: local-first data, frugal and transparent use of AI, no silent overwrites, and no personal data in the repository.

<p align="center">
  <img src="docs/assets/ecosystem.svg" alt="OS Brain ecosystem diagram" width="100%">
</p>

### Projects

| Project | Status | Description |
|---|---|---|
| [**Creative Brain AI**](projects/creative-brain-ai/) | ✅ Available · v0.2 | *Your Second Brain. Your Creative Engine.* Insights from video with Gemini, a provenance-tagged creative context, and **VIDEO EDITOR AI**, a local pipeline that transcribes, cuts and captions short vertical videos. |
| Personal OS AI | 🗓️ Planned | Reserved slot at `projects/personal-os-ai/`. It will be added after its own security and privacy review. |
| OS Brain Core | 🗓️ Planned | `core/`: shared foundation, extracted from the projects only when real duplication appears. |

### Quick start — Creative Brain AI

```powershell
git clone https://github.com/HumbGabriel/OS-brain.git
cd OS-brain/projects/creative-brain-ai
npm install
Copy-Item .env.example .env      # edit it; never commit it
npm test                         # offline: no network, no paid APIs
```

You can also run the tests from the repository root: `npm test` (it delegates to the project). Full guide: [projects/creative-brain-ai/README.md](projects/creative-brain-ai/README.md).

### Repository layout

```
OS-brain/
├── projects/
│   ├── creative-brain-ai/    # available: code, tests, docs, own .gitignore and LICENSE
│   └── personal-os-ai/       # reserved (planned)
├── core/                     # OS Brain Core (planned)
├── docs/                     # ecosystem docs, roadmap and visual assets
├── package.json              # root helper scripts only (no dependencies, no workspaces yet)
└── .gitignore                # global protections; each project keeps its own
```

### Platform support

Windows 11 is the primary platform. On Linux, the Creative Brain AI test suite passes (Node.js 22 + FFmpeg); end-to-end workflows are not verified. macOS is not tested. Details are in each project's README.

### Principles

1. **Local-first.** Media, personal context, databases and credentials stay on your machine and are git-ignored.
2. **Frugal, honest AI.** Hard cost ceilings, one call per batch where possible, and AI claims kept separate from interpretation.
3. **Never destroy.** Outputs are versioned; sources are read-only.
4. **Independent projects.** No cross-project imports until something is deliberately promoted to `core/`.
5. **Offline tests.** No network and no paid APIs in any test suite.

### Contributing, security and license

- [CONTRIBUTING.md](CONTRIBUTING.md), plus each project's own rules
- [SECURITY.md](SECURITY.md): private vulnerability reporting
- [docs/ROADMAP.md](docs/ROADMAP.md)
- [MIT License](LICENSE). Each project also carries its own `LICENSE` and `THIRD_PARTY_NOTICES.md`.

---

## Português

O **OS Brain** é um ecossistema open source de sistemas operacionais movidos a IA, desenvolvido num único monorepo. Cada projeto é independente (dependências, configuração, testes e documentação próprios), e todos seguem os mesmos princípios: dados locais, uso de IA econômico e transparente, nada sobrescrito em silêncio e nenhum dado pessoal no repositório.

### Projetos

| Projeto | Estado | Descrição |
|---|---|---|
| [**Creative Brain AI**](projects/creative-brain-ai/README.pt-BR.md) | ✅ Disponível · v0.2 | *Your Second Brain. Your Creative Engine.* Insights de vídeos com Gemini, contexto criativo com a origem de cada informação e o **VIDEO EDITOR AI**, pipeline local que transcreve, corta e legenda vídeos verticais curtos. |
| Personal OS AI | 🗓️ Planejado | Espaço reservado em `projects/personal-os-ai/`. Entra depois da própria revisão de segurança e privacidade. |
| OS Brain Core | 🗓️ Planejado | `core/`: base compartilhada, extraída dos projetos só quando houver duplicação real. |

### Início rápido — Creative Brain AI

```powershell
git clone https://github.com/HumbGabriel/OS-brain.git
cd OS-brain/projects/creative-brain-ai
npm install
Copy-Item .env.example .env      # edite; nunca versione
npm test                         # offline: sem rede e sem APIs pagas
```

Também dá para rodar os testes da raiz com `npm test` (o comando delega ao projeto). Guia completo: [projects/creative-brain-ai/README.pt-BR.md](projects/creative-brain-ai/README.pt-BR.md).

### Plataformas

A plataforma principal é o Windows 11. No Linux, a suíte de testes do Creative Brain AI passa (Node.js 22 + FFmpeg); os fluxos de ponta a ponta não foram verificados. O macOS não foi testado.

### Princípios

- **Local-first.** Mídia, contexto pessoal, bancos e credenciais ficam no seu computador e fora do Git.
- **IA econômica e honesta.** Tetos de custo, e as afirmações da IA ficam separadas das interpretações.
- **Nada é destruído.** Toda saída é versionada.
- **Projetos independentes.** Nada é compartilhado até ser promovido de forma deliberada ao `core/`.
- **Testes offline.**

### Contribuição, segurança e licença

[CONTRIBUTING.md](CONTRIBUTING.md) · [SECURITY.md](SECURITY.md) · [docs/ROADMAP.md](docs/ROADMAP.md) · [Licença MIT](LICENSE)
