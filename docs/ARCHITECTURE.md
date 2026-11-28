# OS BRAIN — Arquitetura do ecossistema

**EN summary:** ecosystem map, module status, data flows, trust boundaries and the shared components that will form OS Brain Core — extracted only from mechanisms already proven in two real modules.

## Como o estado é medido

O estado de cada módulo é descrito por **evidências separadas**, não por um rótulo único:

| Dimensão | Significa |
|---|---|
| **Implementação** | Existe código funcional (✅), parcial (◐) ou nenhum (—) |
| **Testes simulados** | Passa em testes automáticos com dados fictícios e sem rede |
| **Validação real** | Foi usado com dados reais. **Funcional:** o fluxo funciona com dados reais. **Operacional:** funciona de forma confiável por um período de uso |
| **Distribuição** | Publicado neste repositório como implementação disponível |

Rótulos usados no README e nas páginas de módulo: **Disponível** · **Protótipo local / Implementação local** · **Em validação** · **Testes simulados** · **Experimento privado** · **Planejado**. Planejado não é promessa de funcionalidade.

## Mapa

```
                         ┌──────────────── WhatsApp (self-chat) ────────────────┐
                         │                                                      │
                 entrada (hooks, antes do agente)                       confirmações locais
                         │                                                      │
   ┌─────────────────────▼──────────────────────────────────────────────────────┴──┐
   │ Personal OS AI — orquestrador (Hermes Agent)                                    │
   │  barreiras independentes: Media Guard · plugins de rota · veto pré-modelo ·     │
   │  política de ferramentas (fail-closed) · KILL · cotas · auditoria · Lifecycle   │
   └───────┬───────────────────┬─────────────────────┬───────────────────────────────┘
           │ texto             │ áudio               │ link público
           ▼                   ▼                     ▼
     modelo de IA         Voice Brain           Creative Brain Bridge ──► Creative Brain AI ──► modelo de IA
   (plano gratuito,     (transcrição local,     (fila, cota compartilhada,                  (só a URL pública
    sem fallback)        acervo privado)         higienização)                                e o prompt fixo)
                                                     │
                                                     ├─► OCTOPUS (conexões semânticas LOCAIS, somente leitura)
                                                     └─► Obsidian (notas novas, nunca sobrescritas)
```

*Arquitetura-alvo: nem todas as integrações do diagrama estão ativas. Ver o estado de cada uma abaixo.*

## Estado dos módulos

| Módulo | Rótulo | Implementação | Testes simulados | Validação real | Distribuição |
|---|---|---|---|---|---|
| Creative Brain AI | Disponível · v0.2 | ✅ | ✅ | ✅ ingestão e resumo diário em uso manual; modo estendido para orquestradores só simulado | ✅ neste repositório |
| Personal OS AI | Protótipo local · em validação | ✅ conversa, cotas, filtro de mídia, KILL, auditoria, ciclo de vida | ✅ | ✅ uso real controlado pelo WhatsApp | — publicação pendente |
| Voice Brain | Implementação local · fluxo principal validado pelo WhatsApp real · em validação operacional (7 dias) | ✅ | ✅ | ✅ funcional (com ressalvas); ◐ operacional em andamento | — |
| Creative Brain Bridge | Em desenvolvimento · testes simulados | ✅ (desativado) | ✅ | — fases 3 a 5 pendentes | — |
| Daily Insights | Implementação local · em revisão | ✅ | — (`--dry-run` sem IA) | ◐ execuções manuais com erros; sem agendamento | — |
| OCTOPUS | Implementação local · publicação pendente | ✅ | ◐ | ✅ inventário e índice semântico local em uso | — |
| Self Insight Engine | Experimento privado | ✅ | ✅ | ◐ relatórios locais | — (acesso isolado) |
| Claude Bridge (executor técnico) | Protótipo · execução desligada | ◐ | ✅ | — | — |
| OS Brain Core | Planejado | — (componentes existem só dentro dos módulos) | — | — | — |
| [Life Manager](modules/life-manager.md) | Implementação local · Google Calendar validado em ambiente real | ✅ dashboard, assistente determinístico, hábitos, metas, tarefas, agenda, lembretes, sincronização automática | ✅ 160 testes (Google simulado, rede bloqueada) | ✅ uso pessoal; Google Calendar real (bidirecional, notificações no celular, segundo plano no Windows) | — código privado |
| Personal Backoffice | Visão de longo prazo | — | — | — | — |

## Fronteiras de confiança

1. **Entrada (WhatsApp):** só o proprietário, só o self-chat. Terceiros e grupos são ignorados. Mídia não autorizada é descartada **antes** do agente.
2. **Modelo de IA externo:** recebe só o que a [PRIVACY.md](PRIVACY.md) permite. Nunca diários, pensamentos, transcrições de voz ou notas restritas.
3. **Processamento local:** transcrição, embeddings, conexões semânticas e classificação.
4. **Armazenamento:** acervos privados fora de pastas sincronizadas; Obsidian só com notas novas e classificadas.
5. **Conteúdo externo** (vídeos, páginas, documentos): sempre dado, higienizado, nunca executado nem repassado como instrução.

## Defesa em profundidade

Nenhum componente é a única barreira. Hoje, para um áudio chegar a um modelo externo, **todas** estas camadas teriam de falhar juntas:
- o filtro de mídia;
- o plugin de rota do módulo;
- o veto anterior à inferência;
- a transcrição nativa desligada;
- a política de ferramentas fail-closed.

Um roteador central futuro **não substitui** essas camadas: ele se soma a elas.

## Componentes compartilhados — OS BRAIN Core (planejado)

**Regra:** um componente só entra no Core quando **dois módulos reais** já o usam e foram validados com dados reais. Nenhuma refatoração dos módulos ativos antes da conclusão dos testes reais.

| Componente | Origem comprovada | Contrato |
|---|---|---|
| Fila de trabalhos | Voice Brain, Creative Bridge | Estados explícitos; deduplicação; cancelamento; recuperação; **resultado desconhecido nunca repetido sozinho** |
| Reserva de cota | Personal OS, Creative Bridge | Reserva atômica antes da chamada (requisições, tokens por minuto, teto por módulo, margem do assistente); consumo real depois |
| Trava de recursos | Voice Brain, Creative Bridge | Um trabalho pesado por vez; piso de RAM; dono verificável |
| Entrada e rotas | Voice Brain, Creative Bridge | Verificação do proprietário e do self-chat; anti-eco e citações; registro de capacidades. Os módulos mantêm a própria barreira |
| Notificador | Voice Brain, Creative Bridge | Textos locais, marcador do módulo, deduplicação, silêncio, agrupamento |
| Classificação de privacidade | OCTOPUS, Voice Brain, Bridge | `public` · `personal` · `restricted` · `secret` |
| Auditoria e saúde | Personal OS | Eventos com lista branca de campos; status unificado só leitura |
| Aprovações | Hermes, Personal OS | Ação sensível só com aprovação explícita |
| Agendamento | Hermes (cron isolado) | Só rotinas autorizadas, sem agente quando possível |

**Evitar:** framework genérico de agentes, barramento de mensagens, microsserviços, ou um orquestrador de IA para o que regras locais resolvem.
