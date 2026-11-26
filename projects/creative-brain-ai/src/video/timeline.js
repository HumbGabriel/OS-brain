// Linha do tempo da edição: trechos mantidos, mapeamento de tempos e correções de legenda. Funções puras.

const EPS = 1e-6;
const r3 = (x) => Math.round(x * 1000) / 1000;

/** Normaliza o texto para comparação: minúsculas, sem acentos, só letras e números. */
export function normText(s) {
  return String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
}

/** Arredonda para o quadro mais próximo, para que vídeo e áudio tenham exatamente a mesma duração. */
export function snapToFrame(t, fps = 30) {
  return Math.round(Math.round(t * fps) / fps * 1000) / 1000;
}

/**
 * Duração da transição antes de cada trecho: `within` entre pedaços do mesmo grupo (cortes de pausa),
 * `between` entre grupos diferentes (ex.: K1 → K2). Sem configuração, cortes secos (0).
 */
export function transitionDurations(pieces, transitions = {}) {
  const within = Number(transitions.within_group_seconds) || 0;
  const between = Number(transitions.between_groups_seconds) || 0;
  return pieces.map((p, i) => {
    if (i === 0) return 0;
    const same = (p.group ?? p.id) === (pieces[i - 1].group ?? pieces[i - 1].id);
    return same ? within : between;
  });
}

/**
 * Valida os trechos mantidos e calcula onde cada um começa no vídeo final.
 * Com transições, cada trecho começa sobreposto ao fim do anterior pela duração da transição.
 */
export function buildSegments(keeps, { transitions, fps } = {}) {
  if (!Array.isArray(keeps) || !keeps.length) throw new Error('O plano não tem trechos mantidos (edit.keep).');
  const snap = (t) => (fps ? snapToFrame(t, fps) : t);
  const sorted = [...keeps].sort((a, b) => a.start - b.start).map((k) => ({ ...k, start: snap(k.start), end: snap(k.end) }));
  const trans = transitionDurations(sorted, transitions);
  let length = 0;
  let lastEnd = -Infinity;
  return sorted.map((k, i) => {
    if (!(Number.isFinite(k.start) && Number.isFinite(k.end) && k.end > k.start)) throw new Error(`Trecho inválido: ${k.id ?? '?'}`);
    if (k.start < lastEnd - EPS) throw new Error(`Trechos sobrepostos em ${k.id ?? k.start}`);
    const d = k.end - k.start;
    if (trans[i] && (trans[i] * 2 > d || trans[i] * 2 > sorted[i - 1].end - sorted[i - 1].start)) {
      throw new Error(`Trecho ${k.id} curto demais para uma transição de ${trans[i]} s`);
    }
    lastEnd = k.end;
    const seg = { id: k.id, group: k.group ?? k.id, start: k.start, end: k.end, duration: r3(d), transition_in: trans[i], output_start: r3(length - trans[i]) };
    length += d - trans[i];
    return seg;
  });
}

export function totalDuration(segments) {
  return r3(segments.reduce((s, x) => s + (x.end - x.start) - (x.transition_in ?? 0), 0));
}

/**
 * Converte um tempo do vídeo original para o vídeo final.
 * Se o instante foi cortado: null (padrão), ou o limite mais próximo com clamp 'start'/'end'.
 */
export function mapTime(t, segments, clamp = null) {
  for (const s of segments) {
    if (t >= s.start - EPS && t <= s.end + EPS) return r3(s.output_start + (t - s.start));
  }
  if (clamp === 'start') {
    const next = segments.find((s) => s.start > t);
    return next ? next.output_start : null;
  }
  if (clamp === 'end') {
    const prev = [...segments].reverse().find((s) => s.end < t);
    return prev ? r3(prev.output_start + prev.duration) : null;
  }
  return null;
}

/**
 * Divide trechos mantidos removendo silêncios internos (pausas).
 * Deixa `marginBefore` s depois da fala e `marginAfter` s antes da próxima fala, para não cortar sílabas.
 * Silêncios na borda do trecho só encurtam o trecho.
 */
export function splitByPauses(keeps, silences, { minPause = 0.35, marginBefore = 0.06, marginAfter = 0.09, minPiece = 0.3 } = {}) {
  const out = [];
  for (const k of keeps) {
    let start = k.start;
    let end = k.end;
    const inner = [];
    for (const s of silences) {
      const a = Math.max(s.start, start);
      const b = Math.min(s.end, end);
      if (b - a < minPause) continue;
      if (a <= start + EPS) { start = Math.max(start, b - marginAfter); continue; }
      if (b >= end - EPS) { end = Math.min(end, a + marginBefore); continue; }
      inner.push([a + marginBefore, b - marginAfter]);
    }
    inner.sort((x, y) => x[0] - y[0]);
    let cursor = start;
    let pieces = [];
    for (const [cutA, cutB] of inner) {
      if (cutA > cursor) pieces.push([cursor, cutA]);
      cursor = Math.max(cursor, cutB);
    }
    if (end > cursor) pieces.push([cursor, end]);
    // Pedaço curto na borda do trecho = sobra de ruído antes/depois da pausa: descartado.
    while (pieces.length > 1 && pieces[0][1] - pieces[0][0] < minPiece) pieces.shift();
    while (pieces.length > 1 && pieces.at(-1)[1] - pieces.at(-1)[0] < minPiece) pieces.pop();
    // Pedaço curto no meio: a pausa vizinha é mantida (une com o próximo) para nunca perder uma palavra.
    const merged = [];
    for (const p of pieces) {
      const prev = merged.at(-1);
      if (prev && (prev[1] - prev[0] < minPiece || p[1] - p[0] < minPiece)) prev[1] = p[1];
      else merged.push([...p]);
    }
    pieces = merged;
    pieces.forEach(([a, b], i) => {
      out.push({ ...k, id: pieces.length > 1 ? `${k.id}.${i + 1}` : k.id, group: k.group ?? k.id, start: r3(a), end: r3(b), duration: r3(b - a) });
    });
  }
  return out;
}

/**
 * Aplica correções de texto às palavras da transcrição.
 * Cada correção { at, from, to } procura, perto de `at`, uma sequência de palavras cujo texto normalizado
 * é igual a `from`, e a troca pelas palavras de `to`, distribuindo o tempo proporcionalmente.
 */
export function applyCorrections(words, corrections = []) {
  let out = words.map((w) => ({ ...w }));
  const applied = [];
  const notFound = [];
  for (const c of corrections) {
    if (c.approved === false) continue;
    const target = normText(c.from);
    let match = null;
    for (let i = 0; i < out.length && !match; i += 1) {
      if (out[i].start < c.at - 2 || out[i].start > c.at + 4) continue;
      let acc = '';
      for (let j = i; j < out.length && acc.length < target.length; j += 1) {
        acc += normText(out[j].word);
        if (acc === target) { match = [i, j]; break; }
        if (!target.startsWith(acc)) break;
      }
    }
    if (!match) { notFound.push(c); continue; }
    const [i, j] = match;
    const span = out.slice(i, j + 1);
    const tokens = String(c.to).trim().split(/\s+/);
    const trailing = (span.at(-1).word.match(/[.,;:!?…]+$/) ?? [''])[0];

    // Palavras iguais no começo/fim mantêm seus tempos originais; só o miolo alterado é redistribuído.
    let pre = 0;
    while (pre < span.length && pre < tokens.length && normText(span[pre].word) === normText(tokens[pre])) pre += 1;
    let suf = 0;
    while (suf < span.length - pre && suf < tokens.length - pre
      && normText(span[span.length - 1 - suf].word) === normText(tokens[tokens.length - 1 - suf])) suf += 1;
    // Inserção pura (ex.: "que saída" → "que a saída"): divide o tempo com a palavra seguinte.
    if (span.length - pre - suf === 0 && suf > 0) suf -= 1;

    const midOld = span.slice(pre, span.length - suf);
    const midNew = tokens.slice(pre, tokens.length - suf);
    const prob = Math.min(...(midOld.length ? midOld : span).map((w) => w.probability ?? 1));
    const start = midOld.length ? midOld[0].start : span[pre - 1]?.end ?? span[0].start;
    const end = midOld.length ? midOld.at(-1).end : start;
    const weights = midNew.map((t) => Math.max(1, t.length));
    const total = weights.reduce((a, b) => a + b, 0) || 1;
    let cursor = start;
    const middle = midNew.map((t, k) => {
      const dur = ((end - start) * weights[k]) / total;
      const w = { start: r3(cursor), end: r3(k === midNew.length - 1 ? end : cursor + dur), word: t, probability: prob, corrected: true };
      cursor += dur;
      return w;
    });
    const replaced = [...span.slice(0, pre), ...middle, ...span.slice(span.length - suf)];
    const last = replaced.at(-1);
    if (last && !/[.,;:!?…]$/.test(last.word)) replaced[replaced.length - 1] = { ...last, word: last.word + trailing };
    out = [...out.slice(0, i), ...replaced, ...out.slice(j + 1)];
    applied.push({ ...c, replaced_words: midOld.length });
  }
  return { words: out, applied, notFound };
}

/** Leva as palavras para a linha do tempo final: só entram as que estão dentro de trechos mantidos. */
export function remapWords(words, segments) {
  const result = [];
  for (const w of words) {
    const mid = (w.start + w.end) / 2;
    const seg = segments.find((s) => mid >= s.start - EPS && mid <= s.end + EPS);
    if (!seg) continue;
    const start = Math.max(w.start, seg.start);
    const end = Math.min(w.end, seg.end);
    result.push({ ...w, start: r3(seg.output_start + (start - seg.start)), end: r3(seg.output_start + (end - seg.start)), segment: seg.id });
  }
  return result;
}
