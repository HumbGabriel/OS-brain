# Daily Insights — Implementação local · em revisão

**Função:** resumo diário dos vídeos públicos novos de uma playlist privada (leitura por OAuth), com uma interação de IA por execução e até 10 URLs. É uma variante local do fluxo de resumo diário do Creative Brain AI.

| Item | Estado |
|---|---|
| Implementação | ✅ funcionamento original preservado, sem alterações |
| Testes simulados | — sem suíte automática; há `--dry-run` (lê a playlist, sem chamada de IA e sem gravar estado) |
| Validação real | ◐ execuções manuais, com interações incompletas registradas |
| Agendamento | desativado (nenhuma rotina ativa) |
| Integração com a cota central | proposta aprovada conceitualmente; implementação **não autorizada** ([BACKLOG B-008](../BACKLOG.md#b-008--processamento-compartilhado-de-vídeos-daily-insights--captura-pelo-whatsapp)) |

**Vai ao modelo externo:** URLs públicas e o prompt fixo.
**Riscos em tratamento:**
- chamadas fora do controle central de cotas;
- modelo e projeto de IA diferentes do restante do ecossistema;
- consumo de tokens de raciocínio imprevisível em vídeos longos.
