# 0004 — OS BRAIN Core por extração, não por projeto prévio

**Estado:** aceita

**Contexto:** abstrações criadas antes do uso real tendem a ser erradas e a gerar manutenção. Já existem dois módulos reais com mecanismos repetidos (fila, cota, trava, entrada, notificações).

**Decisão:**
- Um componente só entra no Core quando dois módulos reais o usam **e** ambos foram validados com dados reais.
- Nenhuma refatoração dos módulos ativos antes da conclusão dos testes reais.
- Princípios do Core: modularidade, baixo acoplamento, contratos claros, independência de provedores de IA, processamento local, defesa em profundidade, recuperação após falhas, observabilidade.

**Consequências:** duplicação temporária, aceita conscientemente, até a fase B do roadmap.
