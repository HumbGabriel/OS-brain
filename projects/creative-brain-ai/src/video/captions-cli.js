// npm run video:captions -- "video-projects\PROJETO" --plan edit-plan.v2.json --preset limpo [--preview 0-8 | --full] [--dry-run]
// Gera captions/<plano>-<preset>.vN.json (+ .ass) e queima sobre o render base do plano (que não tem texto).
// Nunca sobrescreve arquivos; sem --preview nem --full, faz a prévia padrão 0-8.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCaptionSpec } from './captions/engine.js';
import { specToAss } from './captions/ass-writer.js';
import { loadPreset, checkFont, listPresets, withResolvedFont } from './captions/presets.js';
import { buildPreviewArgs, buildContactSheetArgs, buildBurnArgs, parsePreviewRange } from './captions/preview.js';
import { resolveTool, runTool } from './tools.js';

const USAGE = [
  'Uso: npm run video:captions -- "video-projects\\PROJETO" --plan edit-plan.vN.json --preset NOME [--preview 0-8 | --full] [--dry-run]',
  `Presets: ${listPresets().join(', ')}`
].join('\n');

const opt = (argv, name) => { const i = argv.indexOf(name); return i < 0 ? { i, v: null } : { i, v: argv[i + 1] ?? null }; };

export function nextCaptionVersion(files, stem) {
  const re = new RegExp(`^${stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.v(\\d+)\\.json$`);
  const used = files.map((f) => re.exec(f)?.[1]).filter(Boolean).map(Number);
  return `v${used.length ? Math.max(...used) + 1 : 1}`;
}

export async function main(argv = process.argv.slice(2), { env = process.env, out = console.log, err = console.error, run = runTool, now = new Date() } = {}) {
  const plan = opt(argv, '--plan');
  const preset = opt(argv, '--preset');
  const prev = opt(argv, '--preview');
  const full = argv.includes('--full');
  const dryRun = argv.includes('--dry-run');
  const values = new Set([plan.i, preset.i, prev.i].filter((i) => i >= 0).map((i) => i + 1));
  const positional = argv.filter((a, i) => !a.startsWith('--') && !values.has(i));
  const unknown = argv.filter((a) => a.startsWith('--') && !['--plan', '--preset', '--preview', '--full', '--dry-run'].includes(a));
  if (unknown.length || positional.length !== 1 || !/^edit-plan\.v\d+\.json$/.test(plan.v ?? '') || !preset.v || (full && prev.i >= 0)) {
    err(USAGE);
    return 2;
  }

  try {
    const projectDir = path.resolve(positional[0]);
    const planData = JSON.parse(fs.readFileSync(path.join(projectDir, plan.v), 'utf8'));
    if (planData.captions?.enabled !== false) throw new Error('O plano queima legendas no render base. Use um plano com captions.enabled = false (ex.: v2).');
    const baseRel = planData.renders?.find((r) => r.version === planData.plan_version)?.file ?? planData.renders?.[0]?.file;
    const base = baseRel ? path.resolve(projectDir, baseRel) : null;
    if (!base || !fs.existsSync(base)) throw new Error(`Render base do plano ${planData.plan_version} não encontrado. Rode antes: npm run video:render -- "${positional[0]}" --plan ${plan.v}`);
    const transcript = JSON.parse(fs.readFileSync(path.resolve(projectDir, planData.source.transcript), 'utf8'));
    const font = checkFont(loadPreset(preset.v), { env });
    if (!font.ok) throw new Error(`Fonte do preset não encontrada: ${font.path}`);
    const presetData = withResolvedFont(loadPreset(preset.v), font);
    const range = full ? null : parsePreviewRange(prev.v ?? '0-8');

    const spec = buildCaptionSpec({ plan: planData, transcript, preset: presetData, project: path.basename(projectDir), now });
    const ass = specToAss(spec, presetData);

    const capDir = path.join(projectDir, 'captions');
    const stem = `${planData.plan_version}-${presetData.name}`;
    const version = nextCaptionVersion(fs.existsSync(capDir) ? fs.readdirSync(capDir) : [], stem);
    const name = `${stem}.${version}`;
    const files = {
      spec: path.join(capDir, `${name}.json`),
      ass: path.join(capDir, `${name}.ass`),
      preview: range ? path.join(capDir, 'previews', `${name}_${range.start}-${range.end}s.mp4`) : null,
      sheet: range ? path.join(capDir, 'previews', `${name}_${range.start}-${range.end}s.png`) : null,
      full: full ? path.join(projectDir, 'renders', `${path.basename(projectDir)}-${planData.plan_version}-legendas-${presetData.name}-${version}.mp4`) : null
    };
    const summary = [
      `${dryRun ? 'SIMULAÇÃO (nada foi gravado)' : 'LEGENDAS GERADAS'} · preset ${presetData.name} · plano ${planData.plan_version} · ${version}`,
      `Beats: ${spec.stats.beats} (conversação ${spec.stats.by_mode.conversacao}, ênfase ${spec.stats.by_mode.enfase}, impacto ${spec.stats.by_mode.impacto}) · Palavras: ${spec.stats.words} · Baixa confiança: ${spec.stats.low_confidence_words}`,
      `Base: ${base}`
    ];
    if (font.fallback) summary.push(`AVISO: fonte principal não encontrada; usando a alternativa "${font.family}" (${font.path}).`);
    if (dryRun) { out([...summary, `Seria gravado: ${Object.values(files).filter(Boolean).join('\n               ')}`].join('\n')); return 0; }

    fs.mkdirSync(path.join(capDir, 'previews'), { recursive: true });
    fs.writeFileSync(files.spec, `${JSON.stringify(spec, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
    fs.writeFileSync(files.ass, ass, { encoding: 'utf8', flag: 'wx' });
    const ffmpeg = resolveTool('ffmpeg', { env });
    const started = Date.now();
    if (range) {
      const relAss = path.relative(capDir, files.ass);
      await run(ffmpeg, buildPreviewArgs({ base, assName: relAss, start: range.start, end: range.end, output: files.preview }), { cwd: capDir, timeoutMs: 10 * 60_000 });
      await run(ffmpeg, buildContactSheetArgs({ preview: files.preview, output: files.sheet, duration: range.end - range.start }), { timeoutMs: 5 * 60_000 });
      summary.push(`Prévia: ${files.preview}`, `Quadros: ${files.sheet}`);
    } else {
      fs.mkdirSync(path.dirname(files.full), { recursive: true });
      await run(ffmpeg, buildBurnArgs({ base, assName: path.basename(files.ass), output: files.full }), { cwd: capDir, timeoutMs: 60 * 60_000 });
      summary.push(`Vídeo: ${files.full}`);
    }
    summary.push(`Especificação: ${files.spec}`, `Tempo: ${Math.round((Date.now() - started) / 1000)} s`);
    out(summary.join('\n'));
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
