# Módulos planejados

Planejados, sem implementação. Planejado não é promessa de funcionalidade. Cada um entra no [ROADMAP](../ROADMAP.md) por prioridade e passa pelo [BACKLOG](../BACKLOG.md).

| Módulo | Escopo | Prioridade | Observações |
|---|---|---|---|
| **OS Brain Core** | Roteamento, filas, cotas, permissões, recursos e notificações compartilhados | P1 | Extraído de componentes já validados em dois módulos ([ADR 0004](../decisions/0004-core-por-extracao.md)) |
| **Life Manager** | Agenda, compromissos, tarefas, lembretes, alarmes, planejamento diário/semanal, conflitos de horário | P1 | Começa local; lembretes aprovados no nível 3 |
| **Proactive Intelligence** | Morning Briefing, Daily Review, Weekly Review, pendências, oportunidades | P1 | Nível 2 (sugere, não executa) |
| **Personal Memory** | Preferências, contexto, decisões, compromissos; retenção e esquecimento | P2 | Sobre a memória com aprovação já existente |
| **Project Manager** | Projetos, prazos, bloqueios, decisões, próximos passos | P2 | Usa as notas de projetos e o OCTOPUS |
| **Communication Manager** | E-mails, resumos, pendências, rascunhos de resposta | P3 | Só leitura no início; envio sempre com aprovação |
| **Document Manager** | Organização, classificação, recuperação e versões de documentos | P3 | Indexação local |
| **Finance Brain** | Despesas, contas, vencimentos, assinaturas, relatórios, alertas | P3 | O mais sensível: só local; nunca executa pagamentos |

No README, Personal Memory, Project, Communication, Document e Finance aparecem agrupados como **Personal Backoffice** (visão de longo prazo).
