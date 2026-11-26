// Animações em tags ASS (libass). Tempos em milissegundos relativos ao início do evento.
// Regra: animações de ESCALA só no bloco inteiro (\an5 + \pos), nunca em palavras soltas — evita o "tremor" de reflow.

export const ENTRIES = Object.freeze(['fade', 'slide-up', 'pop', 'zoom-in']);
export const EXITS = Object.freeze(['fade', 'none']);

const ms = (s) => Math.max(0, Math.round(s * 1000));

/**
 * Tags de posição + entrada + saída do bloco.
 * x,y: centro do bloco. dy: deslocamento extra (camada de sombra).
 */
export function blockMotion({ entry = 'fade', exit = 'fade', x, y, dx = 0, dy = 0, durationMs, entryMs = 140, exitMs = 120 }) {
  if (!ENTRIES.includes(entry)) throw new Error(`Entrada desconhecida: ${entry}`);
  if (!EXITS.includes(exit)) throw new Error(`Saída desconhecida: ${exit}`);
  const px = x + dx;
  const py = y + dy;
  const fadeIn = entry === 'fade' ? entryMs : Math.round(entryMs * 0.6);
  const fadeOut = exit === 'fade' ? Math.min(exitMs, Math.round(durationMs / 3)) : 0;
  const parts = ['\\an5'];
  if (entry === 'slide-up') parts.push(`\\move(${px},${py + 28},${px},${py},0,${entryMs})`);
  else parts.push(`\\pos(${px},${py})`);
  if (entry === 'pop') {
    const peak = Math.round(entryMs * 0.65);
    parts.push(`\\fscx72\\fscy72\\t(0,${peak},\\fscx108\\fscy108)\\t(${peak},${entryMs + 60},\\fscx100\\fscy100)`);
  }
  if (entry === 'zoom-in') {
    const peak = Math.round(entryMs * 0.7);
    parts.push(`\\fscx55\\fscy55\\blur6\\t(0,${peak},0.6,\\fscx106\\fscy106\\blur0)\\t(${peak},${entryMs + 90},\\fscx100\\fscy100)`);
  }
  parts.push(`\\fad(${fadeIn},${fadeOut})`);
  return `{${parts.join('')}}`;
}

/** Revelação por palavra: invisível até ser falada (alpha não altera o layout). */
export function revealTag(wordStartS, beatStartS, { targetAlpha = '00', ms: dur = 90 } = {}) {
  const t = ms(wordStartS - beatStartS);
  if (t <= 20) return `{\\alpha&H${targetAlpha}&}`;
  return `{\\alpha&HFF&\\t(${t},${t + dur},\\alpha&H${targetAlpha}&)}`;
}

/** Palavra ativa: muda só a COR enquanto é falada (sem escala → sem tremor). */
export function activeColorTag(wordStartS, wordEndS, beatStartS, { base, active }) {
  const a = ms(wordStartS - beatStartS);
  const b = Math.max(a + 60, ms(wordEndS - beatStartS));
  return `{\\1c${base}\\t(${a},${a + 40},\\1c${active})\\t(${b},${b + 80},\\1c${base})}`;
}
