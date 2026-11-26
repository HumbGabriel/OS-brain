// npm run ingest -- "URL_DO_VIDEO" [--dry-run]
// O JSON do resultado vai para stdout; mensagens de progresso e erros vão para stderr.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ingestVideo, unverifiedVideo, MODE_SIMPLE, MODE_VERIFIED } from './ingest.js';
import { safeErrorMessage } from './safe-error.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const USAGE = [
  'Uso: npm run ingest -- "https://www.youtube.com/watch?v=ID" [--dry-run] [--confirmar-sem-duracao]',
  '  Modo verificado: usado quando YOUTUBE_API_KEY (ou OAuth) está configurado.',
  '  Modo simples: só GEMINI_API_KEY; metadados e visibilidade não são verificados e a',
  '  análise real exige --confirmar-sem-duracao, pois o limite de duração não pode ser aplicado.'
].join('\n');
const KNOWN_FLAGS = new Set(['--dry-run', '--confirmar-sem-duracao']);

function parseArgs(argv) {
  const flags = argv.filter((a) => a.startsWith('--'));
  const positional = argv.filter((a) => !a.startsWith('--'));
  const unknown = flags.filter((f) => !KNOWN_FLAGS.has(f));
  return {
    dryRun: flags.includes('--dry-run'),
    durationConfirmed: flags.includes('--confirmar-sem-duracao'),
    urls: positional,
    unknown
  };
}

async function loadEnvFile() {
  // dotenv 17 imprime uma dica no stdout por padrão; o modo silencioso mantém o JSON limpo.
  process.env.DOTENV_CONFIG_QUIET ??= 'true';
  try { await import('dotenv/config'); } catch { /* dotenv ainda não instalado: usa apenas o ambiente atual */ }
}

const isSet = (name) => Boolean(process.env[name]?.trim());
const fileExists = (envName, fallback) => fs.existsSync(path.resolve(ROOT, process.env[envName] || fallback));

function metadataSourceName() {
  if (isSet('YOUTUBE_API_KEY')) return 'youtube_data_api_key';
  if (fileExists('GOOGLE_OAUTH_CLIENT_FILE', 'credentials/google-oauth-client.json')
    && fileExists('GOOGLE_OAUTH_TOKEN_FILE', 'credentials/google-oauth-token.json')) return 'youtube_data_api_oauth';
  return null;
}

const SIMPLE_SOURCE = 'nenhuma (modo simples)';

function dryRunSettings(durationConfirmed) {
  const source = metadataSourceName();
  return {
    mode: source ? MODE_VERIFIED : MODE_SIMPLE,
    durationConfirmed,
    metadataSource: source ?? SIMPLE_SOURCE,
    model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    maxOutputTokens: Number(process.env.MAX_OUTPUT_TOKENS) || 1400,
    configuration: {
      // Apenas indica presença; valores nunca são exibidos.
      GEMINI_API_KEY: isSet('GEMINI_API_KEY') ? 'configurada' : 'ausente',
      YOUTUBE_API_KEY: isSet('YOUTUBE_API_KEY') ? 'configurada' : 'ausente',
      youtube_oauth: metadataSourceName() === 'youtube_data_api_oauth' ? 'arquivos presentes' : 'não usado ou ausente'
    }
  };
}

async function realDeps(durationConfirmed, log) {
  const { config } = await import('./config.js');
  const { createInteraction } = await import('./gemini.js');
  const { fetchVideoWithApiKey, fetchVideoWithClient } = await import('./video-metadata.js');

  const source = metadataSourceName();
  const mode = source ? MODE_VERIFIED : MODE_SIMPLE;

  const getMetadata = async (parsed) => {
    if (!source) {
      log('Modo simples: sem YouTube Data API. Título, canal, data, duração e visibilidade não serão verificados.');
      return { video: unverifiedVideo(parsed), source: SIMPLE_SOURCE };
    }
    log(`Modo verificado: obtendo metadados de ${parsed.videoId} pela YouTube Data API...`);
    if (source === 'youtube_data_api_key') {
      return { video: await fetchVideoWithApiKey(parsed.videoId, process.env.YOUTUBE_API_KEY.trim()), source };
    }
    const { getYouTubeClient } = await import('./youtube.js');
    return { video: await fetchVideoWithClient(parsed.videoId, await getYouTubeClient()), source };
  };

  const analyze = ({ video, prompt, systemInstruction, processing }) => createInteraction({
    apiKey: config.geminiApiKey(),
    model: config.geminiModel,
    videos: [video],
    processingSetting: processing,
    prompt,
    systemInstruction,
    temperature: 0.2,
    maxOutputTokens: config.maxOutputTokens,
    thinkingLevel: config.geminiThinkingLevel,
    timeoutMs: config.geminiTimeoutMs
  });

  return {
    mode,
    deps: { getMetadata, analyze },
    settings: { maxVideoSeconds: config.maxVideoSecondsPerRun, processingSetting: config.geminiVideoProcessing, durationConfirmed }
  };
}

export async function main(argv = process.argv.slice(2)) {
  const { dryRun, durationConfirmed, urls, unknown } = parseArgs(argv);
  if (unknown.length) {
    console.error(`Opção desconhecida: ${unknown.join(', ')}\n${USAGE}`);
    return 2;
  }
  if (urls.length !== 1) {
    console.error(`${urls.length ? 'Informe apenas uma URL por vez.' : 'Nenhuma URL informada.'}\n${USAGE}`);
    return 2;
  }

  await loadEnvFile();
  let mode = null;
  try {
    if (dryRun) {
      const plan = await ingestVideo(urls[0], { dryRun: true, settings: dryRunSettings(durationConfirmed) });
      console.log(JSON.stringify(plan, null, 2));
      console.error('\nDRY RUN: nenhuma API foi chamada, nada foi gravado no Obsidian e nenhum arquivo foi criado.');
      return 0;
    }
    const log = (m) => console.error(m);
    const real = await realDeps(durationConfirmed, log);
    mode = real.mode;
    const result = await ingestVideo(urls[0], { settings: real.settings, deps: real.deps, log });
    console.log(JSON.stringify(result, null, 2));
    return 0;
  } catch (error) {
    const code = error.code ? ` [${error.code}]` : '';
    console.error(`ERRO${code}: ${safeErrorMessage(error)}`);
    if (mode === MODE_SIMPLE && error.status >= 400 && error.status < 500) {
      console.error('Observação: no modo simples a visibilidade não foi verificada; o vídeo pode não ser público ou não estar acessível ao Gemini.');
    }
    return error.name === 'YouTubeUrlError' || error.code === 'DURATION_CONFIRMATION_REQUIRED' ? 2 : 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main();
}
