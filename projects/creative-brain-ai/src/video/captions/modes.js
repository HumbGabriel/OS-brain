// Escolha do modo visual de cada beat: conversação (padrão), ênfase (palavra-chave) ou impacto (frase curta com zoom).
import { normText } from '../timeline.js';

export const MODES = Object.freeze(['conversacao', 'enfase', 'impacto']);

function overlap(a0, a1, b0, b1) {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

/**
 * zooms: intervalos no vídeo final ({start, end}). emphasis: lista de palavras-chave.
 * Impacto: beat curto (≤ maxImpactWords) que coincide com um zoom. Ênfase: contém palavra-chave.
 */
export function chooseMode(beat, { zooms = [], emphasis = [], maxImpactWords = 5 } = {}) {
  const keys = new Set(emphasis.map(normText));
  const dur = beat.end - beat.start;
  const zoomHit = zooms.some((z) => overlap(beat.start, beat.end, z.start, z.end) >= Math.min(0.4 * dur, 0.6));
  if (zoomHit && beat.words.length <= maxImpactWords) return { mode: 'impacto', keywords: [] };
  const keywords = beat.words.map((w, i) => (keys.has(normText(w.text)) ? i : -1)).filter((i) => i >= 0);
  if (keywords.length) return { mode: 'enfase', keywords };
  return { mode: 'conversacao', keywords: [] };
}
