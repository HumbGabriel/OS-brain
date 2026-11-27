# 0003 — Defesa em profundidade na entrada

**Estado:** aceita

**Contexto:** a plataforma de agentes executa os plugins de entrada antes da autorização e, em alguns casos de falha, deixa a mensagem passar (falha aberta).

**Decisão:** cada tipo de conteúdo sensível passa por várias barreiras **independentes**:
- filtro de mídia;
- plugin do módulo com barreira própria;
- veto anterior à inferência;
- capacidades nativas arriscadas desligadas;
- política de ferramentas fail-closed.

Um roteador central futuro soma uma camada e não substitui as demais.

**Consequências:** um pouco de duplicação intencional de regras de segurança. Mudanças nas barreiras exigem testes de falha simultânea.
