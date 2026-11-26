# Creative Context Engine

> **EN** below · **PT** [mais abaixo](#português) · Data format reference (PT): [context/README.md](../context/README.md)

The Creative Context Engine keeps a **versioned, provenance-tagged description of a creator**: positioning, editorial and editing direction, visual identity, approved preferences, open tensions and dated audience snapshots. AI-assisted work (scripts, post captions, video captions, edit plans) loads this context first, so suggestions follow the creator's actual decisions instead of generic defaults.

## Provenance — every fact says where it came from

| Value | Meaning | Usable as fact? |
|---|---|---|
| `observado` | Platform metric with a period and a date | Yes, **only for that period** |
| `declarado` | Stated by the creator | Yes, as **the creator's view** — never as a statistic |
| `preferencia-aprovada` | Decision approved earlier, with date and source | Yes, until the creator revises it |
| `proposta` | Suggestion not yet approved | **No** — present it as a proposal only |

## Rules enforced by the validator

- Audience snapshots are immutable and dated (`<platform>-<YYYY-MM-DD>.json`); new data means a new file. The most recent one is current.
- Preferences are never overwritten: a change is a new entry with `supersedes`. Superseded entries stay in history and are excluded from the brief.
- Conflicts go to `tensions` until the creator decides; meanwhile the approved preference applies.
- No demographic inference: never assume income, education, behaviour or language from location, gender or age.
- Percentages, dates, colours and file names are checked.

## Folders and privacy

```
context/
├── examples/      fictitious creator, versioned — used by tests and as a template
├── creator/       your identity and preferences  (git-ignored)
├── audience/      your dated audience snapshots   (git-ignored)
└── proposals/     pending proposals, e.g. palette (git-ignored)
```

## Usage

```powershell
Copy-Item context\examples\creator\*   context\creator\
Copy-Item context\examples\proposals\* context\proposals\
npm run context:check                          # validates
npm run context:check -- --brief roteiro       # prints the brief for a purpose
```

Purposes: `legenda-post`, `roteiro`, `legendas-video`, `edicao`. Editing direction and visual identity are included only for `legendas-video` and `edicao`.

Programmatic use: `loadContext(dir)`, `validateContext(ctx)`, `buildCreativeBrief(ctx, { purpose })` from `src/context/index.js`.

**Current scope:** the engine validates context and builds the brief. The other modules do not call it automatically yet; the brief is meant to be given to the AI assistant that writes scripts or proposes edits (see `CLAUDE.md`).

---

## Português

O Creative Context Engine guarda uma **descrição versionada do criador, com a origem de cada informação**: posicionamento, direção editorial e de edição, identidade visual, preferências aprovadas, tensões em aberto e retratos datados de audiência. Todo trabalho criativo assistido por IA carrega esse contexto antes, para seguir as decisões reais do criador.

- **Origens:**
  - `observado`: vale só para o período informado.
  - `declarado`: visão do criador, nunca estatística.
  - `preferencia-aprovada`: vale até ser revisada.
  - `proposta`: nunca vira regra sozinha.
- **Regras:**
  - Retratos de audiência são imutáveis e datados.
  - Preferências nunca são sobrescritas; mudanças usam `supersedes`.
  - Conflitos ficam em `tensions`.
  - Sem inferências demográficas.
- **Privacidade:** `context/creator/`, `context/audience/` e `context/proposals/` ficam fora do Git. Só `context/examples/` (fictício) é versionado, e os testes usam apenas ele.
- **Uso:** copie os exemplos para `context/creator/` e `context/proposals/`, edite e rode `npm run context:check` (ou `-- --brief roteiro`).
- **Escopo atual:** o motor valida o contexto e gera o brief. Os outros módulos ainda não o chamam automaticamente; o brief é entregue ao assistente de IA.
