// Comandos do FFmpeg para queimar legendas sobre o render base (sem texto): prévia curta, folha de quadros e vídeo completo.
// O .ass é lido pelo nome relativo (cwd = pasta das legendas), evitando escapes de "C:\" no filtro.
import path from 'node:path';

const f3 = (x) => Number(x).toFixed(3);

/** Prévia de [start, end): -copyts mantém os tempos originais para o filtro subtitles; depois zera. */
export function buildPreviewArgs({ base, assName, start, end, output }) {
  if (!(end > start)) throw new Error('Intervalo da prévia inválido.');
  return [
    '-hide_banner', '-nostdin', '-loglevel', 'error', '-n',
    '-ss', f3(start), '-t', f3(end - start), '-copyts',
    '-i', `file:${path.resolve(base)}`,
    '-vf', `subtitles=filename=${assName},setpts=PTS-STARTPTS`,
    '-af', 'asetpts=PTS-STARTPTS',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart',
    `file:${path.resolve(output)}`
  ];
}

/** Folha de quadros: N quadros por segundo da prévia, em grade, para revisão rápida. */
export function buildContactSheetArgs({ preview, output, duration, fps = 2, columns = 8, width = 240 }) {
  const frames = Math.max(1, Math.ceil(duration * fps));
  const rows = Math.max(1, Math.ceil(frames / columns));
  return [
    '-hide_banner', '-nostdin', '-loglevel', 'error', '-n',
    '-i', `file:${path.resolve(preview)}`,
    '-vf', `fps=${fps},scale=${width}:-1,tile=${columns}x${rows}:padding=4:color=0x202020`,
    '-frames:v', '1',
    `file:${path.resolve(output)}`
  ];
}

/** Vídeo completo: legendas queimadas; o áudio do render base é copiado sem recompressão. */
export function buildBurnArgs({ base, assName, output }) {
  return [
    '-hide_banner', '-nostdin', '-loglevel', 'error', '-n',
    '-i', `file:${path.resolve(base)}`,
    '-vf', `subtitles=filename=${assName}`,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-c:a', 'copy', '-movflags', '+faststart',
    `file:${path.resolve(output)}`
  ];
}

/** "0-8" ou "45.5-53" → { start, end } com duração entre 1 e 10 s. */
export function parsePreviewRange(text) {
  const m = /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/.exec(String(text ?? '').trim());
  if (!m) throw new Error('Use --preview INÍCIO-FIM em segundos do vídeo final, ex.: 0-8');
  const start = Number(m[1]);
  const end = Number(m[2]);
  if (!(end > start)) throw new Error('A prévia precisa terminar depois de começar.');
  if (end - start > 10 || end - start < 1) throw new Error('A prévia deve ter entre 1 e 10 segundos.');
  return { start, end };
}
