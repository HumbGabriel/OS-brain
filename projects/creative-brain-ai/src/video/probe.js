// Inspeção técnica de vídeos com FFprobe. Somente leitura: nenhum arquivo é criado ou alterado.
import fs from 'node:fs';
import path from 'node:path';
import { resolveTool, runTool, VideoToolError } from './tools.js';

const TARGET = { width: 1080, height: 1920, ratio: 9 / 16 };
const RATIO_TOLERANCE = 0.01; // 1%

const NAMED_RATIOS = [
  ['9:16', 9 / 16], ['16:9', 16 / 9], ['1:1', 1], ['4:5', 4 / 5], ['5:4', 5 / 4],
  ['3:4', 3 / 4], ['4:3', 4 / 3], ['2:3', 2 / 3], ['3:2', 3 / 2], ['21:9', 21 / 9], ['9:21', 9 / 21]
];

/**
 * Argumentos do FFprobe. O prefixo "file:" com caminho absoluto impede que o nome do arquivo seja lido
 * como opção (ex.: "-arquivo.mp4") ou como outro protocolo (ex.: "concat:", "http:").
 */
export function buildProbeArgs(filePath) {
  return [
    '-v', 'error',
    '-hide_banner',
    '-print_format', 'json',
    '-show_format',
    '-show_streams',
    `file:${path.resolve(filePath)}`
  ];
}

export function parseRate(value) {
  if (value == null || value === '' || value === '0/0') return null;
  const [n, d] = String(value).split('/').map(Number);
  if (!Number.isFinite(n)) return null;
  if (d === undefined) return n > 0 ? n : null;
  return d > 0 && n > 0 ? n / d : null;
}

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

function gcd(a, b) { return b ? gcd(b, a % b) : a; }

function rotationOf(stream) {
  const fromSide = (stream.side_data_list ?? []).find((s) => s.rotation != null)?.rotation;
  const raw = fromSide ?? stream.tags?.rotate ?? 0;
  const deg = ((Math.round(Number(raw) || 0) % 360) + 360) % 360;
  return deg;
}

function namedRatio(ratio) {
  const hit = NAMED_RATIOS.find(([, r]) => Math.abs(ratio - r) / r <= RATIO_TOLERANCE);
  return hit ? hit[0] : null;
}

function adaptation(display, orientation, is916) {
  if (is916 && display.height >= TARGET.height) {
    return { needed: false, code: 'OK', message: `Já está em 9:16 com resolução de ${TARGET.width}×${TARGET.height} ou maior. Não precisa de adaptação de formato.` };
  }
  if (is916) {
    return { needed: true, code: 'UPSCALE', message: `Já está em 9:16, mas abaixo de ${TARGET.width}×${TARGET.height}; precisará ser ampliado (pode perder nitidez).` };
  }
  if (orientation === 'horizontal') {
    return { needed: true, code: 'REFRAME_HORIZONTAL', message: 'Vídeo horizontal: precisará de reenquadramento para 9:16 (recorte do assunto principal) ou de composição com fundo/bordas.' };
  }
  if (orientation === 'quadrado') {
    return { needed: true, code: 'REFRAME_SQUARE', message: 'Vídeo quadrado: precisará de recorte lateral ou de composição com bordas para 9:16.' };
  }
  return { needed: true, code: 'ADJUST_VERTICAL', message: 'Vídeo vertical fora de 9:16: precisará de recorte leve ou de bordas para chegar a 9:16.' };
}

/** Converte a saída JSON do FFprobe em um resumo técnico. Pura: não acessa disco nem processos. */
export function summarizeProbe(probe, { filePath = null, fileSizeBytes = null } = {}) {
  const streams = probe?.streams ?? [];
  const format = probe?.format ?? {};
  const video = streams.find((s) => s.codec_type === 'video' && s.disposition?.attached_pic !== 1);
  if (!video) throw new VideoToolError('NO_VIDEO_STREAM', 'O arquivo não contém uma faixa de vídeo.');
  const audio = streams.find((s) => s.codec_type === 'audio') ?? null;

  const codedW = num(video.width);
  const codedH = num(video.height);
  if (!codedW || !codedH) throw new VideoToolError('NO_DIMENSIONS', 'Não foi possível obter a resolução do vídeo.');

  const sar = parseRate(String(video.sample_aspect_ratio ?? '1:1').replace(':', '/')) ?? 1;
  const rotation = rotationOf(video);
  const rotated = rotation === 90 || rotation === 270;
  let displayW = Math.round(codedW * sar);
  let displayH = codedH;
  if (rotated) [displayW, displayH] = [displayH, displayW];

  const ratio = displayW / displayH;
  const g = gcd(displayW, displayH);
  const orientation = ratio < 1 - RATIO_TOLERANCE ? 'vertical' : ratio > 1 + RATIO_TOLERANCE ? 'horizontal' : 'quadrado';
  const is916 = Math.abs(ratio - TARGET.ratio) / TARGET.ratio <= RATIO_TOLERANCE;

  const avgFps = parseRate(video.avg_frame_rate);
  const baseFps = parseRate(video.r_frame_rate);
  const fps = avgFps ?? baseFps;
  const variableFrameRate = Boolean(avgFps && baseFps && Math.abs(avgFps - baseFps) / baseFps > 0.02);

  const durationSeconds = num(format.duration) ?? num(video.duration);
  const size = fileSizeBytes ?? num(format.size);
  const transfer = video.color_transfer ?? null;
  const hdr = transfer === 'smpte2084' || transfer === 'arib-std-b67';

  const notes = [];
  if (!audio) notes.push('Sem faixa de áudio.');
  if (variableFrameRate) notes.push('Taxa de quadros variável (comum em celulares); a edição deve converter para FPS constante.');
  if (hdr) notes.push('Vídeo em HDR; será preciso converter para SDR para manter as cores corretas nas redes.');
  if (rotation) notes.push(`O arquivo tem rotação de ${rotation}°; a resolução exibida já considera a rotação.`);
  if (!durationSeconds) notes.push('Duração não informada pelo arquivo.');

  return {
    file: filePath ? { path: filePath, name: path.basename(filePath), size_bytes: size } : { size_bytes: size },
    container: format.format_long_name || format.format_name || null,
    duration_seconds: durationSeconds,
    video: {
      codec: video.codec_name ?? null,
      codec_long: video.codec_long_name ?? null,
      profile: video.profile ?? null,
      coded_width: codedW,
      coded_height: codedH,
      width: displayW,
      height: displayH,
      rotation,
      aspect_ratio: `${displayW / g}:${displayH / g}`,
      aspect_ratio_named: namedRatio(ratio),
      aspect_ratio_decimal: Number(ratio.toFixed(4)),
      orientation,
      fps: fps ? Number(fps.toFixed(3)) : null,
      variable_frame_rate: variableFrameRate,
      bit_rate: num(video.bit_rate),
      pixel_format: video.pix_fmt ?? null,
      hdr
    },
    audio: audio ? {
      present: true,
      codec: audio.codec_name ?? null,
      channels: num(audio.channels),
      sample_rate: num(audio.sample_rate),
      bit_rate: num(audio.bit_rate)
    } : { present: false },
    overall_bit_rate: num(format.bit_rate),
    vertical_9_16: { is_9_16: is916, target: `${TARGET.width}×${TARGET.height}`, adaptation: adaptation({ width: displayW, height: displayH }, orientation, is916) },
    notes
  };
}

/** Valida o caminho antes de chamar o FFprobe. Somente leitura. */
export function checkInputFile(filePath) {
  if (!filePath || !String(filePath).trim()) throw new VideoToolError('FILE_MISSING', 'Informe o caminho de um arquivo de vídeo.');
  const abs = path.resolve(String(filePath).trim().replace(/^"|"$/g, ''));
  let stat;
  try { stat = fs.statSync(abs); } catch { throw new VideoToolError('FILE_NOT_FOUND', `Arquivo não encontrado: ${abs}`); }
  if (!stat.isFile()) throw new VideoToolError('NOT_A_FILE', `O caminho não é um arquivo: ${abs}`);
  if (stat.size === 0) throw new VideoToolError('EMPTY_FILE', `O arquivo está vazio: ${abs}`);
  return { abs, size: stat.size };
}

/** Inspeciona um vídeo com FFprobe e devolve o resumo técnico. */
export async function probeVideo(filePath, { env = process.env, ffprobePath, run = runTool, timeoutMs = 60_000 } = {}) {
  const { abs, size } = checkInputFile(filePath);
  const executable = ffprobePath ?? resolveTool('ffprobe', { env });
  const { stdout } = await run(executable, buildProbeArgs(abs), { timeoutMs });
  let parsed;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    throw new VideoToolError('PROBE_INVALID_OUTPUT', 'O FFprobe devolveu uma resposta que não é JSON.');
  }
  return summarizeProbe(parsed, { filePath: abs, fileSizeBytes: size });
}
