# OS BRAIN — Innovation Backlog

**EN summary:** a permanent place to record ideas without interrupting current work. Registering an idea never starts its development; each item is scored and prioritized by real value to the owner's life.

## Como usar

1. Registre a ideia com o modelo abaixo, **sem** iniciar desenvolvimento.
2. Pontue os critérios de 1 a 5.
3. A prioridade sai da pontuação e do momento do roadmap; o proprietário decide.
4. Só itens aprovados viram fase no [ROADMAP.md](ROADMAP.md).

## Critérios de priorização (1 = baixo, 5 = alto)

| Critério | Pergunta | Sentido |
|---|---|---|
| Tempo economizado | Quanto tempo devolve por semana? | ↑ melhor |
| Redução de carga mental | Quanto tira da cabeça (lembrar, procurar, decidir o óbvio)? | ↑ melhor |
| Frequência de uso | Quantas vezes por semana será usado? | ↑ melhor |
| Confiabilidade alcançável | Dá para torná-lo robusto com a infraestrutura atual? | ↑ melhor |
| Privacidade | Consegue funcionar local ou com o mínimo externo? | ↑ melhor |
| Custo operacional | Cabe no custo zero e nas cotas gratuitas? | ↑ melhor (5 = sem custo) |
| Esforço de manutenção | Quanto trabalho contínuo exige? | ↑ melhor (5 = quase nenhum) |

**Pontuação** = soma dos critérios (7 a 35). Desempate: carga mental, depois frequência.

## Modelo de item

```markdown
### <ID> — <Título>
- Problema:
- Benefício esperado:
- Dependências:
- Complexidade: baixa | média | alta
- Custo: R$ 0 | <estimativa>
- Riscos:
- Pontuação: tempo _ · carga _ · frequência _ · confiabilidade _ · privacidade _ · custo _ · manutenção _ = __
- Prioridade: P0 | P1 | P2 | P3
- Critérios de conclusão:
- Estado: registrada | aprovada | em desenvolvimento | concluída | descartada
```

## Itens registrados

| ID | Título | Pontuação | Prioridade | Estado |
|---|---|---|---|---|
| B-001 | Cota única para todos os módulos de IA | 31 | P0 | aprovada |
| B-002 | Lembretes e tarefas em linguagem natural pelo WhatsApp | 32 | P1 | registrada |
| B-003 | Morning Briefing com dados locais | 30 | P1 | registrada |
| B-004 | Status unificado de todos os módulos | 27 | P1 | registrada |
| B-005 | Intenções em linguagem natural por regras locais | 29 | P1 | registrada |
| B-006 | Política de notificações (silêncio, agrupamento, deduplicação) | 26 | P1 | registrada |
| B-007 | Limpeza segura dos registros originais com conteúdo pessoal | 24 | P2 | registrada |
| B-008 | Processamento compartilhado de vídeos (Daily Insights + captura pelo WhatsApp) | 31 | P0 | aprovada conceitualmente · bloqueada até a fase 3 da ponte |
| B-009 | Limpeza segura do cache de mídias descartadas | 28 | P1 | registrada |
| B-010 | Monitoramento do pico de RAM e da duração das transcrições | 27 | P2 | registrada |
| B-011 | Eventos de voz na auditoria central | 27 | P2 | registrada |
| B-012 | Horário original das mensagens nos registros | 25 | P3 | registrada |
| B-013 | Validação observável do filtro de citações | 27 | P1 (privacidade) | registrada |
| B-014 | Proteção independente contra falhas abertas das barreiras da plataforma | 26 | P1 | registrada |
| B-015 | Política de backup e retenção dos registros de voz | 30 | P1 | registrada |

### B-001 — Cota única para todos os módulos de IA
- Problema: módulos que chamam a IA por fora do controle central podem esgotar a cota gratuita ou gerar custo.
- Benefício esperado: nenhum consumo descoordenado; margem garantida para o assistente.
- Dependências: reserva atômica de cota (já usada pelo Creative Bridge).
- Complexidade: baixa · Custo: R$ 0
- Riscos: estimativa de tokens imprecisa para vídeo; exige calibração com uso real.
- Pontuação: tempo 3 · carga 4 · frequência 5 · confiabilidade 5 · privacidade 5 · custo 5 · manutenção 4 = 31
- Critérios de conclusão: toda chamada externa reserva antes e registra depois; testes simulados; rollback documentado.

### B-002 — Lembretes e tarefas em linguagem natural pelo WhatsApp
- Problema: lembrar de compromissos e pendências consome atenção.
- Benefício esperado: nada esquecido, sem abrir outro aplicativo.
- Dependências: agendamento autorizado, notificador, fila (Core mínimo).
- Complexidade: média · Custo: R$ 0
- Riscos: notificações excessivas; fuso e horário; entendimento errado do pedido.
- Pontuação: tempo 4 · carga 5 · frequência 5 · confiabilidade 4 · privacidade 5 · custo 5 · manutenção 4 = 32
- Critérios de conclusão: criar, listar e cancelar por linguagem natural; entrega no horário; auditoria; KILL respeitado.

### B-003 — Morning Briefing com dados locais
- Problema: começar o dia procurando pendências em vários lugares.
- Benefício esperado: um resumo diário curto com o que importa.
- Dependências: B-002, status dos módulos.
- Complexidade: média · Custo: R$ 0 (dados locais; IA opcional e mínima)
- Riscos: virar ruído; dados incompletos.
- Pontuação: tempo 4 · carga 5 · frequência 5 · confiabilidade 4 · privacidade 4 · custo 5 · manutenção 3 = 30
- Critérios de conclusão: briefing configurável, curto e sem conteúdo restrito enviado a modelos.

### B-008 — Processamento compartilhado de vídeos (Daily Insights + captura pelo WhatsApp)
- Problema: o resumo diário da playlist e a captura manual de vídeos pelo WhatsApp fazem a mesma coisa por caminhos diferentes. São dois clientes de IA, duas persistências, e o resumo diário fica fora do controle central de cotas.
- Benefício esperado: um único caminho de processamento de vídeo. Isso traz:
  - mesma fila (deduplicação, cancelamento, recuperação);
  - mesma reserva de cota (requisições, tokens por minuto, margem do assistente);
  - mesmo gravador de conhecimento no Obsidian;
  - nenhum risco de custo descoordenado.
- Dependências:
  - **fase 3 do Creative Brain Bridge**: validação real do modelo gratuito com entrada de vídeo, calibração do consumo de tokens e fonte de metadados verificados;
  - confirmação, pelo proprietário, de que os projetos de IA usados não têm faturamento;
  - [ADR 0001](decisions/0001-ia-gratuita-sem-fallback.md) e [ADR 0004](decisions/0004-core-por-extracao.md).
- Complexidade: média · Custo: R$ 0
- Riscos:
  - estimativa de tokens imprecisa para vídeo (o raciocínio do modelo domina o consumo);
  - mudança de comportamento do resumo diário, que hoje é um lote único;
  - acoplamento prematuro, que exige extração e não uma cópia.
- Pontuação: tempo 3 · carga 4 · frequência 5 · confiabilidade 4 · privacidade 5 · custo 5 · manutenção 5 = 31
- Prioridade: P0 (risco de custo) · implementação **não autorizada** nesta etapa.
- Plano em duas etapas, sem duplicar funcionalidades:
  1. **Adaptador mínimo e reversível**: reserva de cota antes da chamada e registro depois; chave e modelo do orquestrador; desligado por padrão.
  2. **Convergência**: o resumo diário passa a produzir itens na fila da ponte, um vídeo por item, e o segundo cliente de IA é removido.
- Garantias até a implementação:
  - o funcionamento original do Daily Insights é preservado;
  - todos os agendamentos ficam desativados;
  - nenhuma chave ou modelo é alterado.
- Critérios de conclusão:
  - toda chamada de vídeo, manual ou diária, reserva antes e registra depois no controle único;
  - testes simulados com rede bloqueada;
  - rollback por configuração;
  - nenhuma execução sem a chave e o modelo do orquestrador;
  - agendamento só com aprovação.

### B-009 a B-015 — Melhorias do Voice Brain (origem: validação funcional da Etapa 4)

Registradas sem implementação. Nenhuma delas autoriza exclusão automática de arquivos.

| ID | Problema | Benefício | Dependências | Complexidade · Custo | Riscos | Pontuação (tempo·carga·freq·conf·priv·custo·manut) | Critério de conclusão |
|---|---|---|---|---|---|---|---|
| B-009 | Mídias descartadas (ex.: imagens) ficam no cache local da plataforma | Menos resíduo privado em disco | Definição de política com o proprietário | baixa · R$ 0 | Apagar algo necessário | 2·4·4·4·5·5·4 = 28 | Limpeza só de mídias **descartadas**, com registro, prazo aprovado e teste; nunca áudios do acervo |
| B-010 | Pico de RAM e duração por transcrição não são registrados | Calibrar limites e detectar degradação | Fila do Voice Brain | baixa · R$ 0 | Overhead mínimo | 2·3·5·4·5·5·3 = 27 | Métricas por trabalho visíveis no status, sem conteúdo |
| B-011 | Eventos de voz não aparecem na auditoria central | Rastreabilidade única | Auditoria com lista branca de campos | baixa · R$ 0 | Registrar conteúdo por engano | 1·3·5·5·5·5·3 = 27 | Eventos (recebido, armazenado, falha) sem texto nem identificadores |
| B-012 | A data de gravação usa o horário de recebimento | Cronologia exata | Horário original exposto pela plataforma | baixa · R$ 0 | Horário ausente ou fuso errado | 1·2·5·4·5·5·3 = 25 | Horário original quando disponível; recebimento como alternativa declarada |
| B-013 | A barreira que bloqueia citações não deixa registro observável | Prova de funcionamento em uso real | Registro de descarte sem conteúdo | baixa · R$ 0 | Registrar conteúdo citado | 1·4·3·5·5·5·4 = 27 (prioridade P1 por tratar de privacidade) | Teste real com o descarte registrado por camada |
| B-014 | Se as barreiras de entrada falharem juntas, a plataforma deixa passar | Defesa que não depende da própria plataforma | Desenho próprio; possível impacto em desempenho | alta · R$ 0 | Complexidade; falsos bloqueios | 1·4·5·4·5·5·2 = 26 | Proteção independente validada em teste de falha simultânea |
| B-015 | Não há política formal de backup e retenção dos registros de voz | Nada se perde; retenção decidida, não acidental | Destino de backup local fora de pastas sincronizadas | média · R$ 0 | Backup expor dados `restricted` | 3·5·4·4·5·5·4 = 30 | Política aprovada; backup testado com restauração; retenção explícita |

### B-004 a B-007
Registrados para detalhamento quando entrarem em avaliação.
