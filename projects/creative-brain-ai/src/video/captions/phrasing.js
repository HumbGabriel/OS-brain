// Quebra das palavras em "beats" (blocos de legenda) com regras do português brasileiro.
import { normText } from '../timeline.js';

/** Palavras que não devem terminar uma linha ou um bloco (artigos, preposições, conjunções, clíticos). */
export const WEAK_WORDS = new Set([
  'o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas',
  'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas', 'ao', 'aos', 'a', 'pra', 'pro', 'para', 'por', 'pelo', 'pela', 'com', 'sem',
  'e', 'ou', 'mas', 'que', 'se', 'nem', 'como', 'quando', 'porque',
  'me', 'te', 'lhe', 'nao', 'seu', 'sua', 'meu', 'minha', 'teu', 'tua', 'esse', 'essa', 'este', 'esta', 'isso', 'aquele', 'aquela',
  'todo', 'toda', 'todos', 'todas', 'cada', 'onde', 'cujo', 'cuja', 'qual'
].map(normText));

export const isWeak = (w) => WEAK_WORDS.has(normText(w.text ?? w));

const chars = (words) => words.map((w) => w.text).join(' ').length;

/** Divide palavras em linhas equilibradas, sem terminar a 1ª linha em palavra fraca. */
export function splitLines(words, { maxChars = 18, maxLines = 2 } = {}) {
  if (chars(words) <= maxChars || maxLines < 2 || words.length < 2) return [words];
  let best = null;
  for (let i = 1; i < words.length; i += 1) {
    const a = chars(words.slice(0, i));
    const b = chars(words.slice(i));
    const over = Math.max(0, a - maxChars) + Math.max(0, b - maxChars);
    const score = over * 100 + Math.abs(a - b) + (isWeak(words[i - 1]) ? 40 : 0) + (a > b ? 0 : 2);
    if (!best || score < best.score) best = { i, score };
  }
  return [words.slice(0, best.i), words.slice(best.i)];
}

/**
 * Agrupa palavras em beats. Quebra em: fim de frase, pausa longa, troca de trecho do roteiro ou capacidade cheia.
 * Ao quebrar por capacidade, uma palavra fraca no fim passa para o próximo beat.
 */
export function buildBeats(words, { maxChars = 18, maxLines = 2, maxGap = 0.45, maxDuration = 3.2, minDuration = 0.7, leadIn = 0.05, hold = 0.15 } = {}) {
  const capacity = maxChars * maxLines;
  const groups = [];
  let cur = [];
  const flush = () => { if (cur.length) groups.push(cur); cur = []; };

  for (const w of words) {
    const prev = cur.at(-1);
    if (prev) {
      const hardBreak = prev.endsSentence || w.start - prev.end > maxGap || w.group !== prev.group;
      const full = chars([...cur, w]) > capacity || w.end - cur[0].start > maxDuration;
      if (hardBreak) flush();
      else if (full) {
        const carry = [];
        while (cur.length > 1 && isWeak(cur.at(-1))) carry.unshift(cur.pop());
        flush();
        cur = carry;
      }
    }
    cur.push(w);
  }
  flush();

  // Palavra órfã (bloco de 1 palavra) volta para o bloco anterior se couber e a pausa for curta.
  for (let i = groups.length - 1; i > 0; i -= 1) {
    const g = groups[i];
    const prev = groups[i - 1];
    if (g.length === 1 && prev.at(-1).group === g[0].group && g[0].start - prev.at(-1).end <= 0.6
      && chars([...prev, ...g]) <= capacity + 6 && !prev.at(-1).endsSentence) {
      prev.push(g[0]);
      groups.splice(i, 1);
    }
  }

  const beats = groups.map((ws, i) => ({ id: `B${i + 1}`, words: ws, start: ws[0].start, end: ws.at(-1).end }));
  beats.forEach((b, i) => {
    const prevEnd = i ? beats[i - 1].end : 0;
    const next = beats[i + 1];
    b.start = Math.max(prevEnd, b.start - leadIn);
    let end = b.end + hold;
    if (end - b.start < minDuration) end = b.start + minDuration;
    b.end = next ? Math.min(end, next.words[0].start - leadIn) : end;
    if (b.end <= b.start) b.end = b.start + 0.1;
    b.start = Math.round(b.start * 1000) / 1000;
    b.end = Math.round(b.end * 1000) / 1000;
  });
  return beats;
}
