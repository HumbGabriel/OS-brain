# 0001 — IA em plano gratuito, sem fallback, com cota central

**Estado:** aceita

**Contexto:** a restrição atual é custo adicional zero. Chaves diferentes não garantem cotas independentes, porque a cota pode ser por projeto. Fallback para outro modelo ou provedor pode gerar custo sem aviso.

**Decisão:**
- Um único modelo gratuito por instalação, sem fallback.
- Toda chamada externa de qualquer módulo reserva cota **antes** (requisições, tokens por minuto, teto do módulo, margem do assistente) e registra o consumo real **depois**, num controle único.
- Cota esgotada bloqueia novas chamadas e avisa o proprietário.

**Consequências:** módulos que chamam a IA fora do orquestrador precisam de um adaptador de cota. A estimativa de tokens de vídeo precisa de calibração com uso real. A gratuidade de um modelo ou plano não é garantia permanente: a decisão é revista se as condições do provedor mudarem.

**Aplicação atual:** o Personal OS e o Creative Brain Bridge (testes simulados) seguem esta decisão. O Daily Insights ainda não segue; a integração está registrada em [BACKLOG B-008](../BACKLOG.md#b-008--processamento-compartilhado-de-vídeos-daily-insights--captura-pelo-whatsapp) e depende da fase 3 da ponte.
