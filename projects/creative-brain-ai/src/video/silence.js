// Detecção de silêncios no áudio com o filtro silencedetect do FFmpeg (somente leitura).
import path from 'node:path';
import { runTool } from './tools.js';

/** Lê as linhas "silence_start"/"silence_end" do FFmpeg. */
export function parseSilenceLog(text, totalDuration = null) {
  const out = [];
  let open = null;
  for (const m of String(text).matchAll(/silence_(start|end): (-?[0-9.]+)/g)) {
    const t = Math.max(0, Number(m[2]));
    if (m[1] === 'start') open = t;
    else if (open != null) { out.push({ start: open, end: t, duration: Math.round((t - open) * 1000) / 1000 }); open = null; }
  }
  if (open != null && totalDuration != null && totalDuration > open) {
    out.push({ start: open, end: totalDuration, duration: Math.round((totalDuration - open) * 1000) / 1000 });
  }
  return out;
}

export function buildSilenceArgs(input, { noiseDb = -38, minDuration = 0.25 } = {}) {
  return ['-hide_banner', '-nostdin', '-i', `file:${path.resolve(input)}`, '-map', '0:a:0',
    '-af', `silencedetect=noise=${noiseDb}dB:d=${minDuration}`, '-f', 'null', '-'];
}

export async function detectSilences(input, { ffmpeg, noiseDb, minDuration, totalDuration, run = runTool } = {}) {
  const { stderr } = await run(ffmpeg, buildSilenceArgs(input, { noiseDb, minDuration }), { timeoutMs: 10 * 60_000 });
  return parseSilenceLog(stderr, totalDuration);
}
