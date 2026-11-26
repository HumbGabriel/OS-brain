// Palavras prontas para legenda: correções aprovadas, acentuação normalizada (NFC) e tempos no vídeo final.
import { buildSegments, applyCorrections } from '../timeline.js';

const r3 = (x) => Math.round(x * 1000) / 1000;

/**
 * Leva palavras para o vídeo final pelo pedaço com MAIOR sobreposição (não pelo ponto médio).
 * Motivo: o Whisper costuma marcar o início da palavra antes do som real; com cortes de pausa
 * feitos pelo áudio, o ponto médio pode cair fora do pedaço e a palavra sumiria da legenda.
 * Descarta só palavras realmente cortadas (sobreposição < minOverlap s).
 */
export function mapWordsByOverlap(words, segments, { minOverlap = 0.06, minWordDuration = 0.04 } = {}) {
  const out = [];
  for (const original of words) {
    // Palavras com duração zero (acontece no Whisper) ganham uma duração mínima para não sumirem.
    const w = { ...original, end: Math.max(original.end, original.start + minWordDuration) };
    let best = null;
    for (const s of segments) {
      const ov = Math.min(w.end, s.end) - Math.max(w.start, s.start);
      if (ov > (best?.ov ?? 0)) best = { s, ov };
    }
    if (!best || best.ov < Math.min(minOverlap, (w.end - w.start) * 0.5)) continue;
    const { s } = best;
    const start = Math.max(w.start, s.start);
    const end = Math.min(w.end, s.end);
    out.push({ ...w, start: r3(s.output_start + (start - s.start)), end: r3(s.output_start + (end - s.start)), segment: s.id });
  }
  // Mantém a ordem falada: nunca reordena; só garante tempos não decrescentes.
  for (let i = 1; i < out.length; i += 1) {
    if (out[i].start < out[i - 1].start) out[i].start = out[i - 1].start;
    if (out[i].end < out[i].start) out[i].end = out[i].start;
  }
  return out;
}

/** Texto exibido: NFC, sem vírgula/ponto final; mantém ? e !. */
export function displayText(word, casing = 'normal') {
  const clean = String(word).normalize('NFC').trim().replace(/[.,;:…]+$/u, '');
  return casing === 'upper' ? clean.toLocaleUpperCase('pt-BR') : clean;
}

/**
 * Palavras do vídeo final (mesma linha do tempo do render base: cortes + transições).
 * Cada palavra traz: text (exibição), raw, start, end, group, lowConfidence, endsSentence.
 */
export function buildTokens(transcript, plan) {
  const segments = buildSegments(plan.edit.keep, { transitions: plan.transitions, fps: plan.output?.fps ?? 30 });
  const all = transcript.segments.flatMap((s) => s.words);
  const { words, notFound } = applyCorrections(all, plan.captions?.corrections ?? []);
  if (notFound.length) {
    const e = new Error(`Correções não localizadas na transcrição: ${notFound.map((c) => `"${c.from}"`).join(', ')}`);
    e.code = 'CORRECTION_NOT_FOUND';
    throw e;
  }
  const groupOf = new Map(segments.map((s) => [s.id, s.group]));
  return mapWordsByOverlap(words, segments).map((w) => ({
    raw: w.word.normalize('NFC'),
    text: displayText(w.word),
    start: w.start,
    end: Math.max(w.end, w.start + 0.04),
    group: groupOf.get(w.segment) ?? w.segment,
    lowConfidence: (w.probability ?? 1) < 0.5,
    endsSentence: /[.!?…]$/.test(w.word.trim())
  })).filter((w) => w.text);
}
