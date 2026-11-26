# Creative Brain AI — regras de desenvolvimento (para pessoas e assistentes de código)

O Creative Brain AI reúne módulos independentes: o pipeline de conhecimento (resumo diário de uma playlist privada do YouTube e ingestão de vídeo avulso via Gemini), a gravação de notas no Obsidian (biblioteca), o Creative Context Engine e o VIDEO EDITOR AI. As regras abaixo valem para qualquer contribuição. Contexto real do criador, vídeos e credenciais nunca entram no Git (veja `.gitignore` e `SECURITY.md`).

O pipeline de conhecimento lê a playlist com OAuth, seleciona vídeos públicos novos e envia até 10 URLs públicas em uma única interação ao Gemini para gerar uma pílula diária.

## Regras obrigatórias
- Claude Code é usado apenas para desenvolver e revisar o código. Ele não participa da execução diária.
- O Hermes Agenda executa o script Python em modo `no-agent`; essa execução não chama o modelo do Hermes.
- A única chamada de IA do fluxo diário é uma interação direta com a Gemini API via HTTP REST.
- Não crie múltiplos agentes, loops de correção nem chamadas por vídeo.
- Não aumente `MAX_NEW_VIDEOS_PER_RUN`, `INITIAL_BACKFILL_COUNT` ou `MAX_OUTPUT_TOKENS` sem autorização explícita.
- Não processe mais de 10 URLs de vídeo por interação Gemini.
- A entrada direta de vídeo do Gemini aceita apenas vídeos públicos do YouTube. No fluxo da playlist e no modo verificado do `ingest`, vídeos privados, não listados ou com visibilidade não confirmada devem ser ignorados e reportados.
- Exceção autorizada pelo usuário: o modo simples do `ingest` (somente `GEMINI_API_KEY`) envia a URL sem verificar visibilidade nem metadados. Nesse modo, o resultado deve marcar título, canal, data, duração e visibilidade como não verificados, e nada sobre o vídeo pode ser inventado.
- Quando a duração for desconhecida (sempre no modo simples), a análise real só pode ocorrer com confirmação explícita (`--confirmar-sem-duracao`), avisando que `MAX_VIDEO_SECONDS_PER_RUN` não será aplicado.
- Não use scraping, automação de navegador, `yt-dlp` ou bibliotecas não oficiais para extrair vídeos/legendas.
- Não alegue análise profunda quando a API não confirmou a conclusão da interação.
- Diferencie o que o vídeo afirma, as interpretações e ideias originais sugeridas.
- Cada insight deve apontar ao vídeo de origem.
- `store: false` deve permanecer habilitado na chamada Gemini.
- Nunca imprima nem registre chaves Gemini ou tokens OAuth.
- Nunca versione `.env`, arquivos em `credentials/`, banco SQLite, relatórios ou dados privados.
- Faça mudanças pequenas e focadas; mantenha Node.js ESM e suporte a Windows 11.
- Não adicione serviços pagos nem novas dependências sem explicar a necessidade e obter autorização.

## Arquitetura
- Node.js 20+ para coleta e orquestração.
- YouTube Data API v3 com OAuth `youtube.readonly` para ler a playlist privada.
- SQLite para estado, deduplicação e histórico de processamento.
- Gemini Interactions API para analisar URLs públicas do YouTube, preferencialmente com `gemini-3.5-flash-lite` e processamento de vídeo `agentic`.
- Uma chamada consolidada por execução, somente quando existirem vídeos públicos pendentes.
- Hermes Cron usa um script local em modo `no-agent` às 20h `America/Sao_Paulo`.
- Relatórios Markdown ficam em `reports/`.

## Ingestão de vídeo individual (`npm run ingest -- "URL" [--dry-run] [--confirmar-sem-duracao]`)
- Não depende da playlist. Aceita apenas `youtube.com/watch?v=` e `youtu.be/`; a URL é normalizada para `https://www.youtube.com/watch?v=ID`.
- Modo verificado: escolhido automaticamente quando `YOUTUBE_API_KEY` (ou OAuth) está configurado. Consulta a YouTube Data API, exige vídeo público e aplica `MAX_VIDEO_SECONDS_PER_RUN`.
- Modo simples: escolhido quando só `GEMINI_API_KEY` existe. Não chama a YouTube Data API; exige `--confirmar-sem-duracao`.
- Sempre uma única interação Gemini com um vídeo e `store: false`. O resultado é JSON em stdout, separando `source_claims`, `ai_interpretations` e `creative_ideas`, com `verification` indicando o que não foi verificado.
- `--dry-run` não chama APIs, não grava no Obsidian e não cria arquivos.
- Os testes (`npm test`) nunca acessam a rede nem o cofre Obsidian real.

## VIDEO EDITOR AI (`src/video/`)
- Módulo independente do sistema de conhecimento: não importa `config.js`, `ingest.js` nem `obsidian.js`.
- FFmpeg/FFprobe são executados sempre com `execFile`, argumentos em lista e `shell: false`; nunca monte comandos como texto para um shell.
- Entradas do FFprobe usam `file:` + caminho absoluto, para que nomes de arquivo não sejam lidos como opções ou protocolos.
- `FFMPEG_PATH`/`FFPROBE_PATH` são opcionais; o padrão é encontrar os executáveis pelo PATH.
- `video:probe` é somente leitura. Nunca modifique, mova ou apague vídeos de origem.
- Vídeos, planos e renders ficam em `video-projects/` (fora do Git); não grave vídeos no OneDrive nem no cofre Obsidian.
- Os testes usam apenas saídas simuladas do FFprobe e vídeos sintéticos temporários; nunca vídeos pessoais.
- Fluxo: `video:probe` → cópia de trabalho 1080×1920 SDR em `work/` → `video:transcribe` (faster-whisper local) → `video:plan` → revisão humana → `video:render`.
- `video:plan` gera sempre a próxima versão (`edit-plan.vN.json/.md`) e nunca sobrescreve. Padrões aprovados pelo criador: sem legendas/títulos queimados, corte de pausas ≥ 0,35 s pelo silêncio real (< -38 dB), transições de 0,1 s (pausas) e 0,2 s (entre trechos).
- `video:render` nunca sobrescreve (`-n`) e recusa o render se uma correção de legenda aprovada não for encontrada.
- Transcrição: Python 3.12 do uv + bibliotecas em `tools/transcribe/site-packages` (sem venv: o Smart App Control bloqueia o python.exe de venvs). Nunca desative o Smart App Control. Fora do Windows, defina `TRANSCRIBE_PYTHON` (ou use o `python3` do PATH); dependências em `tools/transcribe/requirements.txt`.

## CREATIVE CONTEXT ENGINE (`context/`, `src/context/`, `npm run context:check`)
- Antes de gerar roteiros, legendas de post, legendas de vídeo ou planos de edição, carregue o contexto com `buildCreativeBrief` (ou `npm run context:check -- --brief <finalidade>`).
- Toda informação tem origem: `observado` (métrica datada de plataforma), `declarado` (dito pelo criador), `preferencia-aprovada` (decisão anterior) ou `proposta` (não aprovada). Nunca apresente `declarado` como estatística nem `proposta` como regra.
- Retratos de audiência são imutáveis e datados (`context/audience/<plataforma>-<data>.json`, fora do Git). Dados novos = arquivo novo.
- Nunca sobrescreva preferências: mudanças entram como novas entradas com `supersedes`; conflitos ficam em `tensions` até decisão do criador. Enquanto houver tensão aberta, vale a preferência aprovada.
- Nunca presuma renda, escolaridade, comportamento ou linguagem a partir de localização, gênero ou idade; não use gírias ou estereótipos para "falar com a periferia".
- A paleta de `context/proposals/` só vira preset de legenda após aprovação explícita do criador.
- `context/creator/`, `context/audience/` e `context/proposals/` são privados (fora do Git). Testes e documentação usam apenas o contexto fictício de `context/examples/`; nunca copie dados reais para lá.

## MOTION CAPTIONS ENGINE (`src/video/captions/`, `npm run video:captions`)
- Legendas são queimadas num 2º passo sobre o render base SEM texto (plano com `captions.enabled = false`). Nunca altere o render base.
- Prévia de 1–10 s (`--preview INÍCIO-FIM`) antes de qualquer render completo (`--full`). Especificação versionada em `captions/<plano>-<preset>.vN.json` + `.ass`; nunca sobrescreve.
- Animação de ESCALA só no bloco inteiro; palavra ativa e revelação usam só cor/alpha (evita tremor por reflow). Não use `\r` (reseta as animações do bloco).
- Palavras são mapeadas ao vídeo final pela maior sobreposição (não pelo ponto médio) e nunca reordenadas; correções preservam tempos de palavras inalteradas.
- Presets em `src/video/captions/presets/*.json`; posições respeitam `SAFE_AREA` (estimada — conferir sobre capturas reais das plataformas).
- A fonte principal dos presets (Segoe UI Black) não é distribuída. `font.fallbacks` lista alternativas livres usadas só quando a principal não existe; `CAPTIONS_FONTS_DIR` muda a pasta de busca. No Windows com a fonte instalada, nada muda.

## Critérios de qualidade
- O modo `--dry-run` não altera o banco e não chama Gemini.
- Erros HTTP 429/5xx não marcam vídeos como processados; o próximo agendamento pode tentar novamente.
- Se não houver vídeo público pendente, não deve haver chamada Gemini.
- O relatório deve registrar o modelo e o uso de tokens retornado pela API, quando disponível.
- Se a interação Gemini falhar ou retornar saída vazia, não marque os vídeos como processados.
