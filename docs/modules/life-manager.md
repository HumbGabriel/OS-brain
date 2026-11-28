# Life Manager — Implementação local · Google Calendar validado em ambiente real · código privado

**Função:** organização pessoal local, com hábitos, metas, tarefas, compromissos e lembretes, um dashboard próprio e um assistente conversacional determinístico. Tem integração bidirecional com uma agenda exclusiva do Google Calendar.

**Distribuição:** o código **não** está neste repositório. É uma implementação local, de uso pessoal, que só será publicada depois de uma auditoria dedicada (segredos, dados pessoais e licenças). O site institucional descreve a integração com o Google em [Google Calendar](https://humbgabriel.github.io/OS-brain/google-calendar.html).

| Item | Estado |
|---|---|
| Implementação | ✅ local (Python, só biblioteca padrão; SQLite; API em 127.0.0.1) |
| Dashboard pessoal | ✅ funcional: Hoje, Assistente, Hábitos, Tarefas, Agenda, Metas, Analytics e Ajustes; tema claro e escuro; sessão local com CSRF |
| Gestão de hábitos, metas, tarefas e compromissos | ✅ em uso real |
| Life Assistant | ✅ determinístico, por regras locais, sem modelo de linguagem; confirmação para ações sensíveis; desfazer; idempotência |
| Inteligência contextual | ✅ local: contexto de conversa por sessão, construção guiada de metas, planejamento do dia e da semana, horários livres e ritmo das metas |
| Google Calendar | ✅ validado em ambiente real: agenda exclusiva “OS BRAIN”, só eventos selecionados, sincronização bidirecional, conflitos nunca sobrescritos |
| Sincronização automática | ✅ ativa: imediata depois de alterações locais e periódica (5 min), com trava única e backoff |
| Notificações | ✅ nativas do Google Calendar no celular, com recebimento confirmado no teste real; avisos pelo WhatsApp ainda não existem |
| Execução em segundo plano | ✅ tarefa do Agendador do Windows (usuário comum, sem janela) para quando o dashboard está fechado |
| Testes | ✅ 160 automatizados, todos aprovados (dados fictícios, Google simulado e rede externa bloqueada) |
| LLM local | ◐ provedor e proteção de recursos implementados; benchmark semântico **bloqueado por falta de RAM**; desativado |
| WhatsApp | — planejado (adaptador preparado e desligado; nenhum plugin instalado) |

**O que vai ao Google:** só compromissos marcados pelo usuário: título, horários, local, lembretes e um identificador interno. As notas vão só se o usuário ativar a opção.

**O que vai a modelos de IA:** nada. O assistente é local e por regras, e dados do Google Calendar não são enviados a modelos.

**Credenciais:** cofre DPAPI do Windows, fora do Git e de pastas sincronizadas.

**Limites conhecidos:**
- o consentimento OAuth expira em 7 dias enquanto o projeto Google estiver em “Testing”;
- eventos recorrentes criados no Google não são importados;
- alterações feitas no celular aparecem aqui em até um ciclo de 5 min.
