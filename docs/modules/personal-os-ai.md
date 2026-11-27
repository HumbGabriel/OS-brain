# Personal OS AI — Protótipo local · em validação

**Função:** secretário executivo digital e orquestrador central, sobre o Hermes Agent, com o WhatsApp (self-chat do proprietário) como interface. Ainda não é distribuído neste repositório (`projects/personal-os-ai/` reservado).

| Capacidade | Implementação | Testes simulados | Validação real |
|---|---|---|---|
| Conversa por texto com modelo gratuito, sem fallback | ✅ | ✅ | ✅ uso controlado |
| Controle de cotas (portão antes do turno, medição, freio) | ✅ | ✅ | ✅ |
| Filtro de mídia (somente texto e comandos autorizados; filtro de eco) | ✅ | ✅ | ✅ filtro de eco na versão instalada, ativo após reinício |
| Veto pré-modelo para mídia e conteúdo do diário de voz | ✅ | ✅ | ✅ pelo executor real de hooks |
| KILL, auditoria com lista branca, política de ferramentas fail-closed | ✅ | ✅ | ✅ |
| Ciclo de vida: iniciar, parar, reiniciar, status, monitor com redação | ✅ | ✅ | ✅ |
| Memória gravada só com aprovação | ◐ sem retenção/esquecimento | — | ✅ |
| Executor técnico restrito | ◐ execução desligada | ✅ | — |
| Rotinas agendadas | ◐ agendador isolado, sem rotinas autorizadas | ✅ | — |

**Vai ao modelo externo:** o texto da conversa autorizada.
**Limites conhecidos:**
- Depende de detalhes internos da versão fixada do Hermes; atualizações exigem revalidação.
- Os registros originais da plataforma guardam conteúdo pessoal; o monitor apenas os redige na tela.
- Gratuidade do modelo não é garantia permanente.
