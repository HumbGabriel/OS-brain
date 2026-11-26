# Resumo diário (Daily Digest) — guia de configuração

> Parte do pipeline de conhecimento do Creative Brain AI. Guia em português; visão geral do projeto em [README.pt-BR.md](../README.pt-BR.md).

Fluxo local para Windows 11: lê uma playlist privada do YouTube, seleciona vídeos públicos novos e gera uma pílula diária em Markdown com a Gemini API. O Hermes Agent agenda a execução às 20h em modo `no-agent`.

## Arquitetura e economia
- YouTube Data API v3 + OAuth `youtube.readonly`: lê a playlist privada da sua conta.
- Node.js: coleta metadados, confere a visibilidade dos vídeos e chama uma única interação Gemini por lote.
- SQLite: registra vídeos já processados para não repetir análises.
- Gemini Interactions API: analisa diretamente URLs de vídeos públicos do YouTube; não é necessário baixar ou extrair legendas.
- Modelo padrão: `gemini-3.5-flash-lite`, com `thinking_level=minimal` e modo de vídeo `auto` (estático em clipes curtos, agentic em vídeos longos).
- Hermes Cron: apenas executa um script Python local (`no-agent`). O agendador não chama um modelo Hermes e não consome tokens de inferência do Hermes.

O Hermes não é o modelo que resume os vídeos. O processamento de IA é feito diretamente pela Gemini API, usando `GEMINI_API_KEY` do arquivo `.env` deste projeto.

## Limitação importante do YouTube
A playlist pode ser privada, mas cada vídeo enviado ao Gemini precisa ser **público**. Vídeos privados, não listados ou com visibilidade não confirmada são ignorados e registrados como `skipped`. A API de compreensão de vídeo do Gemini documenta até 10 URLs de vídeo por interação; este projeto limita a 5 novos vídeos por execução por padrão.

A documentação do Gemini informa que o uso de URLs do YouTube está em prévia, que o nível gratuito tem limite de 8 horas de vídeo por dia e que só aceita vídeos públicos. O projeto coloca um teto local de 4 horas por execução (`MAX_VIDEO_SECONDS_PER_RUN=14400`) para manter margem. Limites e disponibilidade podem mudar; consulte a documentação oficial antes de aumentar o volume.

## Requisitos
- Windows 11.
- Node.js 20 ou superior.
- Hermes Agent instalado nativamente no Windows.
- Projeto Google Cloud com YouTube Data API v3 habilitada e credencial OAuth de aplicativo para computador.
- Chave Gemini API criada no Google AI Studio.
- Playlist privada criada na mesma conta Google autorizada pelo OAuth.

## Instalação

### 1. Preparar o projeto
Clone o monorepo numa pasta simples, por exemplo `git clone https://github.com/HumbGabriel/OS-brain.git C:\Users\SEU_USUARIO\Projects\OS-brain`. Abra o PowerShell em `OS-brain\projects\creative-brain-ai` (todos os comandos deste guia rodam nessa pasta) e execute:

```powershell
Copy-Item .env.example .env
npm install
```

### 2. Configurar o Google / YouTube
1. No Google Cloud Console, crie um projeto (ou escolha um existente).
2. Habilite **YouTube Data API v3**.
3. Configure a tela de consentimento OAuth e adicione sua conta como usuária de teste se o app estiver em modo de teste.
4. Crie um OAuth Client ID do tipo **Desktop app** e baixe o JSON.
5. Salve o arquivo como `credentials/google-oauth-client.json`.
6. Copie o ID da playlist (valor depois de `list=` na URL) para `YOUTUBE_PLAYLIST_ID` no `.env`.
7. No PowerShell, execute:

```powershell
npm run auth:youtube
```

Abra a URL exibida, escolha a conta Google que possui a playlist privada e conclua a autorização. O token local será salvo em `credentials/google-oauth-token.json`.

### 3. Configurar Gemini
1. Acesse [Google AI Studio](https://aistudio.google.com/app/apikey) e crie uma chave Gemini API.
2. Preencha `GEMINI_API_KEY` no `.env`.
3. Mantenha `GEMINI_MODEL=gemini-3.5-flash-lite` para priorizar custo e rapidez.
4. Não compartilhe o `.env` nem envie a chave em conversas, prints ou repositórios.

**Privacidade e modalidade gratuita:** consulte os termos atuais do Google antes de enviar conteúdo. A documentação da Gemini API diferencia o tratamento de dados entre planos gratuitos e pagos; no nível gratuito, conteúdo enviado pode ser utilizado para melhorar produtos do Google. Este projeto envia URLs públicas do YouTube e um prompt de análise, mas você deve escolher a modalidade compatível com sua preferência de privacidade.

### 4. Testar sem consumir Gemini
Depois do OAuth e de preencher o ID da playlist, execute:

```powershell
npm run run:dry
```

O modo `dry-run` lista os vídeos e a visibilidade encontrada; não modifica o banco e não chama Gemini. Confirme que os itens aparecem como `public`.

### 5. Fazer a primeira análise
Depois de configurar `GEMINI_API_KEY`, execute:

```powershell
npm run run
```

Na primeira execução, o sistema seleciona até os 3 vídeos públicos mais recentes. Vídeos anteriores são marcados como ignorados para evitar um backfill caro. Nas execuções seguintes, processa até 5 vídeos públicos novos por vez. Se houver mais de 5 novos, os restantes permanecem para as próximas execuções.

A pílula fica em:
- `reports/YYYY-MM-DD.md`
- `reports/latest.md`

### 6. Instalar Hermes e agendar às 20h
Instale o Hermes Agent nativamente no Windows (sem WSL) seguindo as instruções oficiais do projeto: [github.com/NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent). Leia o script de instalação antes de executá-lo.

Feche e abra o PowerShell, depois verifique:

```powershell
hermes --version
```

Não é necessário configurar um provedor de modelo dentro do Hermes para este fluxo: o cron usa `--no-agent`, e o script chama Gemini diretamente.

Volte à pasta do projeto e execute:

```powershell
npm run hermes:schedule:install
```

O instalador configura o gateway para iniciar no login do Windows e cria um cron diário às 20:00 no fuso `America/Sao_Paulo`. Confira:

```powershell
hermes gateway status
hermes cron list
```

A tarefa usa entrega local e o relatório final fica na pasta `reports` do projeto. O Hermes também mantém um registro de execução em sua pasta local de cron. Esta versão ainda não envia WhatsApp/Telegram/e-mail.

**Disponibilidade:** o computador precisa estar ligado, com sua sessão do Windows iniciada e o gateway Hermes ativo às 20h. Se o computador estiver desligado ou sem sessão, a execução pode não ocorrer no horário; confira `hermes cron list` e o log do projeto.

Para remover apenas o agendamento deste projeto:

```powershell
npm run hermes:schedule:remove
```

O gateway do Hermes é mantido, pois pode ser usado por outras tarefas.

## Limites e controles
- Uma única interação Gemini por execução, apenas quando há vídeos públicos pendentes.
- Até 5 vídeos novos por execução (máximo técnico de 10 URLs por interação).
- Primeira execução limitada a 3 vídeos públicos recentes.
- Teto de vídeo por execução: 4 horas por padrão, para manter margem abaixo do limite diário de 8 horas documentado para a modalidade gratuita.
- `thinking_level=minimal`, `max_output_tokens=1400`, e processamento agentic de vídeo.
- `store: false` na interação Gemini.
- SQLite evita reprocessar vídeos já concluídos.
- Falha da API não marca vídeos como processados; uma execução futura pode tentar novamente.
- Nenhum vídeo público pendente = nenhuma chamada Gemini.
- `--dry-run` não chama Gemini nem modifica o banco.

## Ajustes em `.env`
- `MAX_NEW_VIDEOS_PER_RUN`: novos vídeos públicos por execução (1 a 10; padrão 5).
- `INITIAL_BACKFILL_COUNT`: vídeos da primeira execução (padrão 3).
- `MAX_VIDEO_SECONDS_PER_RUN`: teto de duração total do lote (padrão 14400 segundos).
- `GEMINI_VIDEO_PROCESSING`: `auto` (padrão: estático abaixo de 5 minutos e agentic a partir daí), `agentic` ou `static`.
- `GEMINI_MODEL`: altere apenas se precisar de outro modelo compatível com video understanding.

## Desenvolvimento
Assistentes de código (por exemplo, Claude Code) podem ser usados para editar e revisar o projeto, mas não são chamados durante a execução diária. Leia `CLAUDE.md` e `CONTRIBUTING.md` antes de fazer alterações. Não aumente cotas, não habilite scraping e não inclua serviços pagos sem autorização.
