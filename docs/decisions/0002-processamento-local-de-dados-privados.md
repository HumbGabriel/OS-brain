# 0002 — Processamento local de dados privados

**Estado:** aceita

**Contexto:** pensamentos, diários e notas pessoais são os dados mais sensíveis do ecossistema, e planos gratuitos de IA podem usar os dados enviados.

**Decisão:** transcrição de voz, embeddings, conexões semânticas e classificação rodam no computador. Dados `restricted` nunca vão a APIs externas sem autorização específica. Acervos privados ficam fora de pastas sincronizadas. Ver [PRIVACY.md](../PRIVACY.md).

**Consequências:** limitação de hardware (RAM) e qualidade dos modelos locais. Exige trava de recursos compartilhada e um trabalho pesado por vez.
