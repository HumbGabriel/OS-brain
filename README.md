<p align="center">
  <img src="docs/assets/os-brain-banner.svg" alt="OS Brain — Your Personal Intelligence Operating System" width="100%">
</p>

<p align="center">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-6D28D9?style=flat-square">
  <img alt="Monorepo" src="https://img.shields.io/badge/repo-monorepo-9333EA?style=flat-square">
  <img alt="Primary platform: Windows 11" src="https://img.shields.io/badge/platform-Windows%2011-A855F7?style=flat-square">
  <img alt="Development: active" src="https://img.shields.io/badge/development-active-312044?style=flat-square">
</p>

<h2 align="center">Your Personal Intelligence Operating System.</h2>
<p align="center"><strong>Think. Create. Automate. Evolve.</strong></p>
<p align="center">Automate bureaucracy. Preserve creativity. Amplify intelligence.</p>
<p align="center"><a href="#english">English</a> · <a href="#português">Português (Brasil)</a></p>

---

## English

**OS Brain** is an open-source initiative to build a personal intelligence operating system: a modular AI ecosystem designed to progressively automate the operational and administrative workload of everyday life.

The goal is not to outsource human thinking, but to free up time and attention for learning, creativity, strategy and decision-making. A personal executive assistant coordinates specialized capabilities, with WhatsApp as the intended primary interface and local-first knowledge management.

### Ecosystem

| Module | Development status | Purpose |
|---|---|---|
| [**Creative Brain AI**](projects/creative-brain-ai/) | Available · v0.2 | Your Second Brain. Your Creative Engine. Video insights with Gemini, provenance-tagged creative context and VIDEO EDITOR AI, a local pipeline for transcribing, cutting and captioning short vertical videos. |
| Personal OS AI | Local prototype · in validation | Personal executive assistant and orchestration through Hermes and WhatsApp. |
| Voice Brain | Local implementation · main flow validated on real WhatsApp · 7-day operational validation | Local speech transcription and private thought capture. |
| Creative Brain Bridge | In development · simulated tests | Connect video capture through WhatsApp to Creative Brain, Obsidian and local semantic retrieval. |
| OCTOPUS | Local implementation · release pending | Knowledge organization, semantic indexing and connections. |
| Self Insight Engine | Private experiment | Longitudinal reflection and insight discovery, with separate access controls. |
| OS Brain Core | Planned | Shared routing, jobs, quotas, permissions, resource management and notifications. |
| [Life Manager](docs/modules/life-manager.md) | Local implementation · Google Calendar validated in real use · private code | Personal dashboard, habits, goals, tasks, events and reminders; deterministic Life Assistant; two-way automatic sync with a dedicated Google Calendar calendar. Local LLM waiting for hardware; WhatsApp planned. |
| Personal Backoffice | Long-term vision | Memory, proactive briefings, projects, communication, documents and finances. |

Website: **[humbgabriel.github.io/OS-brain](https://humbgabriel.github.io/OS-brain/)** (privacy policy, terms and Google Calendar integration).

Only Creative Brain AI is currently distributed as an available implementation in this repository. Local prototypes and private experiments are not public releases. Planned capabilities are not promises of current functionality.

### Architecture

```mermaid
flowchart TD
    U[Human direction and approval] <--> W[WhatsApp]
    W <--> P[Personal OS AI]
    P <--> C[OS Brain Core - planned]
    C --> V[Voice Brain]
    C --> B[Creative Brain Bridge]
    C --> L[Life Manager - local]
    L <--> G[Google Calendar - dedicated calendar]
    C --> A[Personal Backoffice - planned]
    B --> CB[Creative Brain AI]
    B --> O[OCTOPUS - local]
    O --> K[Obsidian]
    B --> K
    V --> R[Private local archive]
    S[Self Insight Engine - separate private environment]
    classDef brain fill:#312044,stroke:#A855F7,color:#FFFFFF;
    class P,C,CB,O brain;
```

*Target architecture, not a diagram of fully deployed integrations. Private archives and Self Insight Engine remain separately controlled; integration requires explicit authorization.*

### Design principles

- **Human direction, AI operations.** Automate repetitive work; preserve human judgment and approval for sensitive actions.
- **Local-first privacy.** Keep private archives, databases and credentials out of Git. External processing is subject to explicit data policies.
- **Frugal, honest AI.** Enforce configured budgets, coordinate quotas and distinguish source claims from AI interpretations. Free-tier availability is not a permanent guarantee.
- **Non-destructive by default.** Preserve sources and avoid silent overwrites or unauthorized deletion.
- **Modular by design.** Extract shared infrastructure into `core/` only when real modules demonstrate the need. Preserve independent security barriers.
- **Test before autonomy.** Prefer offline tests and controlled real-world validation before enabling automated routines.

### Roadmap

| Stage | Focus |
|---|---|
| Foundation | Stabilize Personal OS and validate safety controls. |
| Capture | Validate Voice Brain and Creative Brain Bridge; coordinate Daily Insights quotas. |
| Core | Extract proven shared infrastructure. |
| Life Automation | Natural-language tasks, reminders and planning. |
| Proactive Intelligence | Briefings, approved memory and project follow-up. |
| Personal Backoffice | Communication, documents and finance, with explicit permissions. |
| Autonomous OS | Coordinate authorized routines across modules. |

### Quick start — Creative Brain AI

```powershell
git clone https://github.com/HumbGabriel/OS-brain.git
cd OS-brain/projects/creative-brain-ai
npm install
Copy-Item .env.example .env      # edit it; never commit it
npm test                         # offline: no network, no paid APIs
```

You can also run `npm test` from the repository root. Full guide: [Creative Brain AI README](projects/creative-brain-ai/README.md).

### Repository layout

```text
OS-brain/
├── projects/
│   ├── creative-brain-ai/    # available: code, tests and docs
│   └── personal-os-ai/       # reserved; release pending
├── core/                     # shared foundation (planned)
├── docs/                     # strategy, architecture and visual assets
├── package.json              # root helper scripts
└── .gitignore                # global protections
```

### Platform support

Windows 11 is the primary platform. The Creative Brain AI test suite has passed on Linux (Node.js 22 + FFmpeg); end-to-end workflows have not been verified there. macOS is untested. See each project's README for requirements.

### Documentation

| Document | Description |
|---|---|
| [Vision](docs/VISION.md) | Mission and strategic direction |
| [Architecture](docs/ARCHITECTURE.md) | Modules, data flows and trust boundaries |
| [Privacy](docs/PRIVACY.md) | Data classification and processing rules |
| [Autonomy](docs/AUTONOMY.md) | Autonomy levels and approval criteria |
| [Roadmap](docs/ROADMAP.md) | Development priorities |
| [Innovation Backlog](docs/BACKLOG.md) | Proposed capabilities and prioritization |
| [Architecture decisions](docs/decisions/) | Architecture decision records (ADRs) |
| [Modules](docs/modules/) | Status, interfaces and limits of each module |

### Contributing, security and license

- [CONTRIBUTING.md](CONTRIBUTING.md), plus each project's own rules.
- [SECURITY.md](SECURITY.md): private vulnerability reporting.
- [MIT License](LICENSE). See individual project licenses and third-party notices for applicable terms.

---

## Português

O **OS Brain** é uma iniciativa open source para construir um sistema operacional de inteligência pessoal: um ecossistema modular de IA voltado a automatizar progressivamente a carga operacional, administrativa e burocrática da vida.

O objetivo não é terceirizar o pensamento humano, mas recuperar tempo e atenção para aprender, criar, empreender e tomar decisões. Um secretário executivo digital coordena capacidades especializadas, com o WhatsApp como interface principal pretendida e gestão de conhecimento local-first.

**Automatize a burocracia. Preserve a criatividade. Amplifique a inteligência.**

### Ecossistema

| Módulo | Estado de desenvolvimento | Propósito |
|---|---|---|
| [**Creative Brain AI**](projects/creative-brain-ai/README.pt-BR.md) | Disponível · v0.2 | Insights de vídeos com Gemini, contexto criativo com origem das informações e VIDEO EDITOR AI, pipeline local de transcrição, cortes e legendas de vídeos verticais curtos. |
| Personal OS AI | Protótipo local · em validação | Secretário executivo e orquestração via Hermes e WhatsApp. |
| Voice Brain | Implementação local · fluxo principal validado pelo WhatsApp real · validação operacional de sete dias | Transcrição local e captura privada de pensamentos. |
| Creative Brain Bridge | Em desenvolvimento · testes simulados | Conectar a captura de vídeos pelo WhatsApp ao Creative Brain, Obsidian e busca semântica local. |
| OCTOPUS | Implementação local · publicação pendente | Organização, indexação e conexões de conhecimento. |
| Self Insight Engine | Experimento privado | Reflexão longitudinal e descoberta de insights, com controle de acesso separado. |
| OS Brain Core | Planejado | Roteamento, filas, cotas, permissões, recursos e notificações compartilhados. |
| [Life Manager](docs/modules/life-manager.md) | Implementação local · Google Calendar validado em ambiente real · código privado | Dashboard pessoal, hábitos, metas, tarefas, compromissos e lembretes; Life Assistant determinístico; sincronização automática bidirecional com uma agenda exclusiva do Google Calendar. LLM local aguardando hardware; WhatsApp planejado. |
| Personal Backoffice | Visão de longo prazo | Memória, briefings proativos, projetos, comunicação, documentos e finanças. |

Site: **[humbgabriel.github.io/OS-brain](https://humbgabriel.github.io/OS-brain/)** (política de privacidade, termos e integração com o Google Calendar).

Somente o Creative Brain AI está distribuído como implementação disponível neste repositório. Protótipos locais e experimentos privados não são versões públicas. Funcionalidades planejadas ainda não estão disponíveis.

### Princípios

- **Direção humana, operação pela IA.** Automatizar tarefas repetitivas, preservando o julgamento humano e a aprovação de ações sensíveis.
- **Privacidade local-first.** Acervos privados, bancos e credenciais fora do Git. Processamento externo sujeito a políticas explícitas de dados.
- **IA econômica e honesta.** Respeitar orçamentos configurados, coordenar cotas e separar afirmações da fonte de interpretações. Gratuidade não é garantia permanente.
- **Não destrutivo por padrão.** Preservar fontes e evitar sobrescritas silenciosas ou exclusões não autorizadas.
- **Modularidade.** Extrair componentes para `core/` apenas quando houver necessidade comprovada. Preservar barreiras de segurança independentes.
- **Testes antes da autonomia.** Priorizar testes offline e validação real controlada antes de ativar rotinas automáticas.

### Roadmap

| Etapa | Foco |
|---|---|
| Foundation | Estabilizar o Personal OS e validar as proteções. |
| Capture | Validar Voice Brain e Creative Brain Bridge; coordenar cotas do Daily Insights. |
| Core | Extrair infraestrutura compartilhada comprovada. |
| Life Automation | Tarefas, lembretes e planejamento em linguagem natural. |
| Proactive Intelligence | Briefings, memória aprovada e acompanhamento de projetos. |
| Personal Backoffice | Comunicação, documentos e finanças com permissões explícitas. |
| Autonomous OS | Coordenar rotinas autorizadas entre módulos. |

### Início rápido — Creative Brain AI

```powershell
git clone https://github.com/HumbGabriel/OS-brain.git
cd OS-brain/projects/creative-brain-ai
npm install
Copy-Item .env.example .env      # edite; nunca versione
npm test                         # offline: sem rede e sem APIs pagas
```

Também é possível executar `npm test` na raiz do repositório. Guia completo: [Creative Brain AI em português](projects/creative-brain-ai/README.pt-BR.md).

### Plataformas

Windows 11 é a plataforma principal. A suíte de testes do Creative Brain AI passou no Linux (Node.js 22 + FFmpeg), mas os fluxos de ponta a ponta não foram verificados nessa plataforma. O macOS não foi testado.

### Documentação

| Documento | Descrição |
|---|---|
| [Visão](docs/VISION.md) | Missão e direção estratégica |
| [Arquitetura](docs/ARCHITECTURE.md) | Módulos, fluxos de dados e fronteiras de confiança |
| [Privacidade](docs/PRIVACY.md) | Classificação e regras de processamento de dados |
| [Autonomia](docs/AUTONOMY.md) | Níveis de autonomia e critérios de aprovação |
| [Roadmap](docs/ROADMAP.md) | Prioridades de desenvolvimento |
| [Innovation Backlog](docs/BACKLOG.md) | Novas capacidades e critérios de priorização |
| [Decisões de arquitetura](docs/decisions/) | Registros de decisão (ADRs) |
| [Módulos](docs/modules/) | Estado, interfaces e limites de cada módulo |

### Contribuição, segurança e licença

[CONTRIBUTING.md](CONTRIBUTING.md) · [SECURITY.md](SECURITY.md) · [Licença MIT](LICENSE)

Consulte também as licenças e os avisos de terceiros de cada projeto.

---

<p align="center"><strong>OS BRAIN — Think. Create. Automate. Evolve.</strong></p>
