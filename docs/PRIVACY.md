# OS BRAIN — Privacidade

**EN summary:** four privacy levels; what each module may send to external AI providers; storage rules. Private data is processed locally; restricted data never leaves the machine without specific authorization.

## Níveis

| Nível | Exemplos | Pode ir a um modelo externo? | Armazenamento |
|---|---|---|---|
| `public` | Conteúdo de vídeo público, material feito para publicar (após confirmação) | Sim | Qualquer, inclusive pastas sincronizadas |
| `personal` | Estudos, leituras, análises de conteúdo externo, ideias e roteiros ainda não avaliados | Só o mínimo necessário e só com autorização do módulo | Local; pastas sincronizadas somente por decisão do proprietário |
| `restricted` | Diários, pensamentos gravados, transcrições de voz, relações, saúde, dados de terceiros | **Não**, salvo autorização específica e pontual | Somente local, fora de pastas sincronizadas |
| `secret` | Credenciais, tokens, sessões, chaves | **Nunca** | Arquivos protegidos; nunca impressos nem registrados |

Sem classificação, a nota é tratada como `restricted`.

## Regras permanentes

- Pensamentos, diários, transcrições do Voice Brain e notas restritas **nunca** são enviados a APIs externas sem autorização específica.
- Conexões semânticas são calculadas **localmente**. Títulos, caminhos, trechos e embeddings de notas pessoais não saem do computador.
- Nada nasce `public` automaticamente, nem por estar numa pasta: a publicação é sempre decisão do proprietário.
- Planos gratuitos de IA podem usar os dados enviados para melhorar serviços. Por isso o mínimo necessário vai ao modelo, e o contexto pessoal (como a identidade de marca) só com aprovação.
- Logs e monitores não exibem mensagens, respostas, identificadores de contas ou credenciais. A redação da tela **não** apaga o que o software de terceiros já gravou: a limpeza dos registros originais é tratada à parte.
- Áudios e gravações reais nunca são excluídos automaticamente. A retenção exige aprovação explícita.

## Fluxos por módulo

| Módulo | Vai ao modelo externo | Fica local |
|---|---|---|
| Personal OS (conversa) | Texto da conversa autorizada | Memória pendente, histórico, auditoria |
| Voice Brain | **Nada** | Áudio, transcrição, fila |
| Creative Brain Bridge | URL pública do vídeo e prompt fixo. Perfil editorial mínimo só após aprovação | Resultado, notas, conexões do OCTOPUS |
| Daily Insights | URLs públicas da playlist e prompt fixo | Relatórios, estado |
| OCTOPUS / Self Insight | **Nada** | Tudo |
