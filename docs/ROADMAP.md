# OS Brain — Roadmap

> Direction, not promises. · Direção, não promessas.
> Cada fase exige aprovação explícita antes de começar. Restrição atual: custo adicional zero.

**EN summary:** priorities P0–P3. First stabilize what exists (Voice Brain, Creative Brain Bridge, quota coordination); then extract a minimal OS Brain Core from proven components; then reduce daily mental load (tasks, reminders, briefings).

## Prioridades

| Prioridade | Item | Estado |
|---|---|---|
| **P0** | Voice Brain: concluir a validação operacional | Fluxo principal validado pelo WhatsApp real (Etapa 4 aprovada com ressalvas); validação operacional de sete dias em andamento |
| **P0** | Creative Brain Bridge: fases 3 a 5 (validação real, OCTOPUS e Obsidian, ativação), cada uma com autorização própria | Em desenvolvimento · testes simulados (fase 2 concluída) |
| **P0** | Daily Insights: eliminar o risco de custo e de cotas descoordenadas ([B-008](BACKLOG.md#b-008--processamento-compartilhado-de-vídeos-daily-insights--captura-pelo-whatsapp)) | Auditoria concluída; integração aprovada conceitualmente e bloqueada até a fase 3 da ponte; agendamentos desativados |
| **P1** | OS BRAIN Core mínimo, extraído de componentes já validados | Planejado |
| **P1** | Life Manager: tarefas, agenda e lembretes | Implementação local em uso: dashboard, assistente determinístico e Google Calendar com sincronização automática validada em ambiente real. Pendentes: LLM local (bloqueado por RAM), WhatsApp e publicação do código após auditoria |
| **P1** | Morning Briefing e Daily Review | Geradores locais no Life Manager (sob pedido no assistente); envio proativo ainda desativado |
| **P2** | Personal Memory e Project Manager | Planejado |
| **P3** | Communication, Document Manager e Finance Brain | Planejado |

## Fases

| Fase | Entrega | Autonomia |
|---|---|---|
| **A. Estabilizar** | Validação real do Voice Brain e da ponte; cota única para todos os módulos; documentação atual | Nível 1 |
| **B. Core mínimo** | Fila, reserva de cota, trava de recursos, notificador e entrada, extraídos dos módulos validados; status unificado | Nível 1 |
| **C. Linguagem natural leve** | Intenções comuns resolvidas por regras locais (sem tokens); modelo só para texto ambíguo e nunca com conteúdo privado; comandos continuam como alternativa | Nível 1 |
| **D. Life Manager v1 + briefings** | Tarefas e lembretes locais com agendamento autorizado; briefing matinal e revisão diária com dados locais | Nível 2 no briefing; nível 3 só para lembretes aprovados |
| **E. Memória e projetos** | Preferências, decisões e compromissos com retenção e esquecimento; acompanhamento de projetos | Nível 2 |
| **F. Comunicação, documentos, finanças** | Cada um com auditoria e autorização próprias; finanças por último e só local | Nível 1–2 |

## Ecossistema (repositório)

- [ ] CI com os testes de cada projeto (Windows e Ubuntu).
- [ ] Entrada do Personal OS AI em `projects/` após auditoria dedicada (segredos, dados pessoais, licenças).
- [ ] Escopo do OS Brain Core definido pela duplicação real entre projetos ([ADR 0004](decisions/0004-core-por-extracao.md)).
- [ ] npm workspaces quando dois projetos Node compartilharem ferramentas.
- [ ] Tokens de design da identidade Imperial Purple (`docs/brand/`).
- [x] Site institucional no GitHub Pages (`site/`, publicado por GitHub Actions) — ver [SITE.md](SITE.md).

## Projetos

- Creative Brain AI: [projects/creative-brain-ai/docs/ROADMAP.md](../projects/creative-brain-ai/docs/ROADMAP.md)
- Módulos: [modules/](modules/)
