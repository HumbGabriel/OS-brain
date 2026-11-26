// npm run video:plan -- "video-projects\PROJETO" [--keep "0-5.1,18.3-46.5"] [--from-plan edit-plan.v1.json] [--dry-run]
// Gera o próximo edit-plan.vN.json/.md. Nunca sobrescreve planos existentes nem altera vídeos.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPlan, formatPlanMarkdown, parseKeepRanges, keepsFromPlan, keepsFromTranscript, nextVersion, PLAN_DEFAULTS } from './plan.js';
import { detectSilences } from './silence.js';
import { resolveTool } from './tools.js';

const USAGE = [
  'Uso: npm run video:plan -- "video-projects\\PROJETO" [opções]',
  '  --keep "INÍCIO-FIM,..."     trechos a manter (segundos ou m:ss), ex.: "0-5.1,18.3-46.5,1:16.5-1:24.9"',
  '  --from-plan edit-plan.vN.json  reaproveita trechos, zooms e nota ligada de um plano anterior',
  '  --dry-run                    mostra o resumo sem gravar nada',
  'Sem --keep/--from-plan, mantém toda a fala e corta só as pausas.'
].join('\n');

function option(argv, name) {
  const i = argv.indexOf(name);
  if (i < 0) return { value: null, index: -1 };
  return { value: argv[i + 1] ?? null, index: i };
}

function findWorkingCopy(projectDir, basePlan) {
  if (basePlan?.source?.working_copy) return basePlan.source.working_copy;
  const workDir = path.join(projectDir, 'work');
  const videos = fs.existsSync(workDir) ? fs.readdirSync(workDir).filter((f) => /\.(mp4|mov|mkv)$/i.test(f)) : [];
  if (videos.length !== 1) throw new Error(`Esperava exatamente 1 vídeo em ${workDir} (encontrados: ${videos.length}).`);
  return `work/${videos[0]}`;
}

export async function main(argv = process.argv.slice(2), { env = process.env, out = console.log, err = console.error, now = new Date(), detect = detectSilences } = {}) {
  const keepOpt = option(argv, '--keep');
  const fromOpt = option(argv, '--from-plan');
  const dryRun = argv.includes('--dry-run');
  const valueIdx = new Set([keepOpt.index + 1, fromOpt.index + 1].filter((i) => i > 0));
  const positional = argv.filter((a, i) => !a.startsWith('--') && !valueIdx.has(i));
  const unknown = argv.filter((a) => a.startsWith('--') && !['--keep', '--from-plan', '--dry-run'].includes(a));
  if (unknown.length || positional.length !== 1 || (keepOpt.index >= 0 && !keepOpt.value) || (fromOpt.index >= 0 && !/^edit-plan\.v\d+\.json$/.test(fromOpt.value ?? ''))) {
    err(USAGE);
    return 2;
  }

  try {
    const projectDir = path.resolve(positional[0]);
    const project = path.basename(projectDir);
    const basePlan = fromOpt.value ? JSON.parse(fs.readFileSync(path.join(projectDir, fromOpt.value), 'utf8')) : null;
    const transcriptRel = basePlan?.source?.transcript ?? 'transcript/transcript.json';
    const transcriptPath = path.join(projectDir, transcriptRel);
    if (!fs.existsSync(transcriptPath)) throw new Error(`Transcrição não encontrada: ${transcriptPath}. Rode antes: npm run video:transcribe`);
    const transcript = JSON.parse(fs.readFileSync(transcriptPath, 'utf8'));
    const workingCopy = findWorkingCopy(projectDir, basePlan);
    const input = path.resolve(projectDir, workingCopy);
    if (!fs.existsSync(input)) throw new Error(`Cópia de trabalho não encontrada: ${input}`);

    const words = transcript.segments.flatMap((s) => s.words);
    const keeps = keepOpt.value ? parseKeepRanges(keepOpt.value)
      : basePlan ? keepsFromPlan(basePlan)
        : keepsFromTranscript(words, transcript.audio_duration_seconds);

    const version = nextVersion(fs.readdirSync(projectDir));
    const silences = await detect(input, {
      ffmpeg: resolveTool('ffmpeg', { env }),
      noiseDb: PLAN_DEFAULTS.silence.noiseDb,
      minDuration: PLAN_DEFAULTS.silence.minDuration,
      totalDuration: transcript.audio_duration_seconds
    });
    const plan = buildPlan({ project, version, transcript, silences, keeps, basePlan, workingCopy, transcriptPath: transcriptRel, now });
    const md = formatPlanMarkdown(plan);

    const jsonPath = path.join(projectDir, `edit-plan.${version}.json`);
    const mdPath = path.join(projectDir, `edit-plan.${version}.md`);
    if (!dryRun) {
      fs.writeFileSync(jsonPath, `${JSON.stringify(plan, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
      fs.writeFileSync(mdPath, md, { encoding: 'utf8', flag: 'wx' });
    }
    out([
      dryRun ? 'SIMULAÇÃO (nada foi gravado)' : 'PLANO CRIADO',
      `Versão: ${version}${plan.based_on ? ` (baseado em ${plan.based_on})` : ''}`,
      `Trechos: ${plan.edit.groups.length} · Pedaços após pausas: ${plan.edit.keep.length} · Pausas removidas: ${plan.edit.silence_detection.pauses_removed_seconds} s`,
      `Duração estimada: ${plan.output.estimated_duration_seconds.toFixed(2)} s · Zooms: ${plan.zooms.length} · Legendas: ${plan.captions.enabled ? 'sim' : 'não'}`,
      dryRun ? '' : `Arquivos: ${jsonPath}\n          ${mdPath}`,
      `Próximo passo: revisar o .md e simular o render com --plan edit-plan.${version}.json --dry-run`
    ].filter(Boolean).join('\n'));
    return 0;
  } catch (e) {
    err(`ERRO${e.code ? ` [${e.code}]` : ''}: ${e.message}`);
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.env.DOTENV_CONFIG_QUIET ??= 'true';
  try { await import('dotenv/config'); } catch { /* sem dotenv */ }
  process.exitCode = await main();
}
