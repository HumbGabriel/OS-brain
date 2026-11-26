// npm run video:render -- "video-projects\projeto" [--plan edit-plan.v1.json] [--dry-run]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderProject } from './render.js';

const USAGE = 'Uso: npm run video:render -- "video-projects\\PROJETO" [--plan edit-plan.v1.json] [--dry-run]';

async function loadEnvFile() {
  process.env.DOTENV_CONFIG_QUIET ??= 'true';
  try { await import('dotenv/config'); } catch { /* sem dotenv */ }
}

export async function main(argv = process.argv.slice(2), { env = process.env, out = console.log, err = console.error } = {}) {
  const planIdx = argv.indexOf('--plan');
  const planFile = planIdx >= 0 ? argv[planIdx + 1] : 'edit-plan.v1.json';
  const dryRun = argv.includes('--dry-run');
  const positional = argv.filter((a, i) => !a.startsWith('--') && (planIdx < 0 || i !== planIdx + 1));
  const unknown = argv.filter((a) => a.startsWith('--') && !['--plan', '--dry-run'].includes(a));
  if (unknown.length || positional.length !== 1 || !planFile || /[\\/]/.test(planFile)) { err(USAGE); return 2; }

  try {
    const job = await renderProject(path.resolve(positional[0]), { planFile, dryRun, env });
    const lines = [
      `${dryRun ? 'SIMULAÇÃO (nada foi gravado)' : 'RENDER CONCLUÍDO'}`,
      `Trechos: ${job.segments.length} · Transições suaves: ${job.segments.filter((s) => s.transition_in > 0).length} · Duração final: ${job.duration.toFixed(2)} s · Zooms: ${job.zooms.length} · Correções aplicadas: ${job.corrections.applied}`,
      `Entrada: ${job.input}`,
      `Saída:   ${job.output}`,
      `Legendas: ${job.captionsPath ?? 'desligadas (sem texto queimado no vídeo)'}`
    ];
    if (job.executed) lines.push(`Tempo de render: ${job.seconds} s`);
    out(lines.join('\n'));
    return 0;
  } catch (e) {
    err(`ERRO${e.code ? ` [${e.code}]` : ''}: ${e.message}`);
    return e.code === 'OUTPUT_EXISTS' ? 2 : 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await loadEnvFile();
  process.exitCode = await main();
}
