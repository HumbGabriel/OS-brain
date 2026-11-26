// Renderização a partir do plano de edição (edit-plan.*.json). Usa apenas FFmpeg, sem shell.
// Nunca sobrescreve arquivos (-n) e nunca altera a cópia de trabalho nem o original.
import fs from 'node:fs';
import path from 'node:path';
import { buildSegments, totalDuration, mapTime, applyCorrections, remapWords } from './timeline.js';
import { buildAss } from './captions.js';
import { resolveTool, runTool, VideoToolError } from './tools.js';

const fmt = (x) => Number(x).toFixed(3);
const CAPTIONS_NAME = 'captions.ass';

/** Zooms do plano (tempos do original) → intervalos no vídeo final, descartando os que caíram em cortes. */
export function mapZooms(zooms = [], segments) {
  const out = [];
  for (const z of zooms) {
    // Se a borda do zoom caiu numa pausa removida, usa o limite do trecho mantido mais próximo.
    const a = mapTime(z.at, segments, 'start');
    const b = mapTime(z.until, segments, 'end');
    if (a == null || b == null || b <= a) continue;
    out.push({ start: a, end: b, scale: Number(z.scale) || 1.1, type: z.type ?? 'punch-in' });
  }
  return out;
}

/** Expressão de zoom em função do tempo de entrada (it) do zoompan. Sem vírgulas fora de aspas simples. */
export function zoomExpression(zooms) {
  let expr = '1';
  for (const z of [...zooms].reverse()) {
    const inner = z.type === 'suave'
      ? `1+${fmt(z.scale - 1)}*min(1,(it-${fmt(z.start)})/0.35)`
      : fmt(z.scale);
    expr = `if(between(it,${fmt(z.start)},${fmt(z.end)}),${inner},${expr})`;
  }
  return expr;
}

/** Monta o filtergraph: cortes + concat + zoom + legendas + áudio. */
export function buildFilterGraph(segments, zooms, { width = 1080, height = 1920, fps = 30, audio = {}, captionsFile = CAPTIONS_NAME } = {}) {
  const parts = [];
  const smooth = segments.some((s) => s.transition_in > 0);
  segments.forEach((s, i) => {
    const d = s.end - s.start;
    parts.push(`[0:v]trim=start=${fmt(s.start)}:end=${fmt(s.end)},setpts=PTS-STARTPTS[v${i}]`);
    // Com transições, o acrossfade já suaviza o áudio; sem elas, fades curtíssimos evitam estalos.
    const fades = smooth ? '' : `,afade=t=in:st=0:d=0.015,afade=t=out:st=${fmt(Math.max(0, d - 0.025))}:d=0.025`;
    parts.push(`[0:a]atrim=start=${fmt(s.start)}:end=${fmt(s.end)},asetpts=PTS-STARTPTS${fades}[a${i}]`);
  });
  if (!smooth) {
    parts.push(`${segments.map((_, i) => `[v${i}][a${i}]`).join('')}concat=n=${segments.length}:v=1:a=1[vc][ac]`);
  } else {
    // Encadeia: corte seco (concat de 2) quando transition_in=0; fusão curta (xfade + acrossfade) quando > 0.
    let v = 'v0';
    let a = 'a0';
    let length = segments[0].end - segments[0].start;
    for (let i = 1; i < segments.length; i += 1) {
      const s = segments[i];
      const t = s.transition_in;
      const last = i === segments.length - 1;
      const vo = last ? 'vc' : `vx${i}`;
      const ao = last ? 'ac' : `ax${i}`;
      if (t > 0) {
        parts.push(`[${v}][v${i}]xfade=transition=fade:duration=${fmt(t)}:offset=${fmt(length - t)}[${vo}]`);
        parts.push(`[${a}][a${i}]acrossfade=d=${fmt(t)}:c1=tri:c2=tri[${ao}]`);
      } else {
        parts.push(`[${v}][${a}][v${i}][a${i}]concat=n=2:v=1:a=1[${vo}][${ao}]`);
      }
      length += (s.end - s.start) - t;
      v = vo;
      a = ao;
    }
    if (segments.length === 1) parts.push('[v0]null[vc]', '[a0]anull[ac]');
  }

  const video = [];
  if (zooms.length) {
    video.push(`zoompan=z='${zoomExpression(zooms)}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${width}x${height}:fps=${fps}`);
  }
  video.push('setsar=1');
  if (captionsFile) video.push(`subtitles=filename=${captionsFile}`);
  video.push('format=yuv420p');
  parts.push(`[vc]${video.join(',')}[vout]`);

  const a = [];
  if (audio.highpass_hz) a.push(`highpass=f=${audio.highpass_hz}`);
  if (audio.denoise) a.push('afftdn=nf=-25');
  const lufs = audio.loudness?.integrated_lufs ?? -14;
  const tp = audio.loudness?.true_peak_db ?? -1.5;
  a.push(`loudnorm=I=${lufs}:TP=${tp}:LRA=11`, 'aresample=48000');
  parts.push(`[ac]${a.join(',')}[aout]`);
  return parts.join(';');
}

/** Lista completa de argumentos do FFmpeg (o caminho do arquivo vai como argumento isolado). */
export function buildRenderArgs({ input, output, filterGraph, fps = 30 }) {
  return [
    '-hide_banner', '-nostdin', '-loglevel', 'error', '-n',
    '-i', `file:${path.resolve(input)}`,
    '-filter_complex', filterGraph,
    '-map', '[vout]', '-map', '[aout]',
    '-r', String(fps), '-fps_mode', 'cfr',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
    '-movflags', '+faststart',
    `file:${path.resolve(output)}`
  ];
}

/** Prepara tudo o que o render precisa a partir do plano, sem executar nada. */
export function prepareRender(projectDir, plan, transcript) {
  const fps = plan.output?.fps ?? 30;
  const segments = buildSegments(plan.edit.keep, { transitions: plan.transitions, fps });
  const duration = totalDuration(segments);
  const zooms = mapZooms(plan.zooms, segments);
  const captionsOn = plan.captions?.enabled !== false;
  const overlays = plan.on_screen_text ?? [];
  const burnText = captionsOn || overlays.length > 0;

  let ass = null;
  let corrections = { applied: 0, notFound: [] };
  if (burnText) {
    let outWords = [];
    if (captionsOn) {
      const allWords = transcript.segments.flatMap((s) => s.words);
      const { words, applied, notFound } = applyCorrections(allWords, plan.captions?.corrections ?? []);
      corrections = { applied: applied.length, notFound };
      outWords = remapWords(words, segments);
    }
    ass = buildAss({
      words: outWords,
      style: plan.captions?.style,
      emphasis: plan.captions?.emphasis_words ?? [],
      overlays,
      duration,
      width: plan.output?.width ?? 1080,
      height: plan.output?.height ?? 1920
    });
  }
  const filterGraph = buildFilterGraph(segments, zooms, { audio: plan.audio, fps, captionsFile: burnText ? CAPTIONS_NAME : null });
  const version = plan.plan_version ?? 'v1';
  const rendersDir = path.join(projectDir, 'renders');
  return {
    segments, duration, zooms, ass, filterGraph, corrections, captions_enabled: captionsOn,
    input: path.resolve(projectDir, plan.source.working_copy),
    rendersDir,
    output: path.join(rendersDir, `${plan.project ?? 'reel'}-${version}.mp4`),
    captionsPath: burnText ? path.join(rendersDir, CAPTIONS_NAME.replace('.ass', `-${version}.ass`)) : null
  };
}

/** Executa o render. dryRun=true só devolve o que seria feito. */
export async function renderProject(projectDir, { planFile = 'edit-plan.v1.json', dryRun = false, env = process.env, run = runTool, timeoutMs = 60 * 60_000 } = {}) {
  const plan = JSON.parse(fs.readFileSync(path.join(projectDir, planFile), 'utf8'));
  const transcript = JSON.parse(fs.readFileSync(path.resolve(projectDir, plan.source.transcript), 'utf8'));
  const job = prepareRender(projectDir, plan, transcript);
  if (!fs.existsSync(job.input)) throw new VideoToolError('FILE_NOT_FOUND', `Cópia de trabalho não encontrada: ${job.input}`);
  if (job.corrections.notFound.length) {
    throw new VideoToolError('CORRECTION_NOT_FOUND', `Correções não localizadas na transcrição: ${job.corrections.notFound.map((c) => `"${c.from}"`).join(', ')}`);
  }
  for (const f of [job.output, job.captionsPath].filter(Boolean)) {
    if (fs.existsSync(f)) throw new VideoToolError('OUTPUT_EXISTS', `Já existe ${f}. Nada foi sobrescrito; crie uma nova versão do plano.`);
  }
  if (dryRun) return { ...job, executed: false };

  const ffmpeg = resolveTool('ffmpeg', { env });
  fs.mkdirSync(job.rendersDir, { recursive: true });
  let graph = job.filterGraph;
  if (job.captionsPath) {
    fs.writeFileSync(job.captionsPath, job.ass, { encoding: 'utf8', flag: 'wx' });
    // O filtro subtitles lê o .ass pelo nome relativo (cwd = renders/), evitando escapes de "C:\" no filtergraph.
    graph = graph.replace(`subtitles=filename=${CAPTIONS_NAME}`, `subtitles=filename=${path.basename(job.captionsPath)}`);
  }
  const started = Date.now();
  await run(ffmpeg, buildRenderArgs({ input: job.input, output: job.output, filterGraph: graph, fps: plan.output?.fps ?? 30 }), { timeoutMs, cwd: job.rendersDir });
  return { ...job, executed: true, seconds: Math.round((Date.now() - started) / 1000) };
}
