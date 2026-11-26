import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..');

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Configuração ausente: ${name}. Confira o arquivo .env.`);
  return value;
}

function positiveInt(name, fallback) {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`${name} precisa ser um inteiro positivo.`);
  return n;
}

const videoProcessing = (process.env.GEMINI_VIDEO_PROCESSING || 'auto').toLowerCase();
if (!['auto', 'agentic', 'static'].includes(videoProcessing)) {
  throw new Error('GEMINI_VIDEO_PROCESSING deve ser auto, agentic ou static.')
}

const maxNewVideos = positiveInt('MAX_NEW_VIDEOS_PER_RUN', 5);
if (maxNewVideos > 10) throw new Error('MAX_NEW_VIDEOS_PER_RUN não pode ser maior que 10: o Gemini aceita até 10 vídeos por solicitação.');

export const config = {
  playlistId: () => required('YOUTUBE_PLAYLIST_ID'),
  geminiApiKey: () => required('GEMINI_API_KEY'),
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  geminiThinkingLevel: process.env.GEMINI_THINKING_LEVEL || 'minimal',
  geminiVideoProcessing: videoProcessing,
  geminiTimeoutMs: positiveInt('GEMINI_TIMEOUT_MS', 30 * 60 * 1000),
  maxNewVideos,
  initialBackfillCount: positiveInt('INITIAL_BACKFILL_COUNT', 3),
  maxOutputTokens: positiveInt('MAX_OUTPUT_TOKENS', 1400),
  maxVideoSecondsPerRun: positiveInt('MAX_VIDEO_SECONDS_PER_RUN', 14400),
  oauthClientFile: path.resolve(ROOT, process.env.GOOGLE_OAUTH_CLIENT_FILE || 'credentials/google-oauth-client.json'),
  oauthTokenFile: path.resolve(ROOT, process.env.GOOGLE_OAUTH_TOKEN_FILE || 'credentials/google-oauth-token.json'),
  databaseFile: path.resolve(ROOT, process.env.DATABASE_FILE || 'data/daily-insights.sqlite'),
  reportsDir: path.resolve(ROOT, process.env.REPORTS_DIR || 'reports'),
  logsDir: path.resolve(ROOT, process.env.LOGS_DIR || 'logs')
};
