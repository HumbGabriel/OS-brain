# Creative Brain Bridge — Em desenvolvimento · testes simulados

**Função:** link público do YouTube enviado pelo WhatsApp → fila → análise no Creative Brain AI → conexões semânticas locais (OCTOPUS) → notas no Obsidian → confirmação local.

| Fase | Estado |
|---|---|
| 1. Auditoria e arquitetura | concluída |
| 2. Código e testes simulados (plugin desativado) | concluída |
| 3. Validação real controlada (modelo, metadados, consumo de tokens) | aguardando autorização |
| 4. Conexões do OCTOPUS e gravação real | pendente |
| 5. Ativação no WhatsApp | pendente |

**Comandos previstos:** `/video <link>`, `/videos`, `/video cancelar ID`, `/videostatus`. A captura automática de links fica desligada até a validação real.
**Vai ao modelo externo:** a URL pública e o prompt fixo. O perfil editorial mínimo vai só após aprovação.
**Garantias implementadas** (verificadas só em testes simulados):
- cota compartilhada, com reserva atômica e orçamento de tokens por minuto;
- duração e visibilidade pública verificadas antes da análise;
- chamada com resultado desconhecido nunca é repetida sozinha;
- notas nunca sobrescritas e nunca marcadas como públicas automaticamente.

**Relação com o Daily Insights:** a fila, a reserva de cota e a gravação de conhecimento da ponte são a base prevista para o processamento compartilhado de vídeos ([BACKLOG B-008](../BACKLOG.md#b-008--processamento-compartilhado-de-vídeos-daily-insights--captura-pelo-whatsapp)).
