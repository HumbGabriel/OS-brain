// npm run video:probe -- "C:\caminho\do video.mp4" [--json]
// Somente leitura: executa o FFprobe (sem shell) e mostra o relatório técnico.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { probeVideo } from './probe.js';
import { formatProbeReport } from './report.js';

const USAGE = 'Uso: npm run video:probe -- "CAMINHO_DO_VIDEO.mp4" [--json]';

async function loadEnvFile() {
  // Carrega FFMPEG_PATH / FFPROBE_PATH do .env, se existir. O dotenv 17 fica silencioso para não poluir o JSON.
  process.env.DOTENV_CONFIG_QUIET ??= 'true';
  try { await import('dotenv/config'); } catch { /* dotenv ausente: usa apenas o ambiente atual */ }
}

export async function main(argv = process.argv.slice(2), { env = process.env, out = console.log, err = console.error } = {}) {
  const flags = argv.filter((a) => a.startsWith('--'));
  const files = argv.filter((a) => !a.startsWith('--'));
  const unknown = flags.filter((f) => f !== '--json');
  if (unknown.length) { err(`Opção desconhecida: ${unknown.join(', ')}\n${USAGE}`); return 2; }
  if (files.length !== 1) { err(`${files.length ? 'Informe apenas um arquivo por vez.' : 'Nenhum arquivo informado.'}\n${USAGE}`); return 2; }

  try {
    const info = await probeVideo(files[0], { env });
    out(flags.includes('--json') ? JSON.stringify(info, null, 2) : formatProbeReport(info));
    return 0;
  } catch (error) {
    err(`ERRO${error.code ? ` [${error.code}]` : ''}: ${error.message}`);
    return ['FILE_MISSING', 'FILE_NOT_FOUND', 'NOT_A_FILE', 'EMPTY_FILE'].includes(error.code) ? 2 : 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await loadEnvFile();
  process.exitCode = await main();
}
