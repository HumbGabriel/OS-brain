// Legendas animadas em ASS (libass): blocos de até N palavras, palavra atual destacada.
import { normText } from './timeline.js';

/** #RRGGBB → &H00BBGGRR (formato de cor do ASS). */
export function assColor(hex) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex));
  if (!m) throw new Error(`Cor inválida: ${hex}`);
  return `&H00${m[3]}${m[2]}${m[1]}`.toUpperCase();
}

export function assTime(t) {
  const cs = Math.max(0, Math.round(t * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
}

/** Impede que o texto falado seja interpretado como comando do ASS. */
export function escapeAss(text) {
  return String(text).replace(/\\/g, '/').replace(/\{/g, '(').replace(/\}/g, ')').replace(/[\r\n]+/g, ' ');
}

/** Texto exibido: sem vírgula/ponto final; mantém ? e !. */
export function displayWord(word) {
  return String(word).trim().replace(/[.,;:…]+$/u, '');
}

/** Agrupa palavras em blocos curtos, quebrando em pontuação, pausas ou blocos longos. */
export function chunkWords(words, { maxWords = 3, maxGap = 0.6, maxDuration = 1.8 } = {}) {
  const chunks = [];
  let current = [];
  for (const w of words) {
    const prev = current.at(-1);
    const breakHere = prev && (
      current.length >= maxWords
      || w.start - prev.end > maxGap
      || w.end - current[0].start > maxDuration
      || /[.!?…]$/.test(prev.word)
      || w.segment !== prev.segment
    );
    if (breakHere) { chunks.push(current); current = []; }
    current.push(w);
  }
  if (current.length) chunks.push(current);
  return chunks;
}

function resolveOverlayTime(value, duration) {
  if (typeof value === 'number') return value;
  const m = /^fim(?:-(\d+(?:\.\d+)?))?$/.exec(String(value));
  if (m) return duration - Number(m[1] ?? 0);
  throw new Error(`Tempo de texto na tela inválido: ${value}`);
}

/**
 * Gera o arquivo .ass completo.
 * words: palavras já na linha do tempo final. overlays: textos fixos na tela (on_screen_text do plano).
 */
export function buildAss({ words, style = {}, emphasis = [], overlays = [], duration, width = 1080, height = 1920 }) {
  const font = (style.font ?? 'Arial Black').split(' (')[0].trim();
  const size = style.size_px ?? 78;
  const white = assColor(style.color ?? '#FFFFFF');
  const hi = assColor(style.highlight_color ?? '#FFD400');
  const outline = assColor(style.outline_color ?? '#000000');
  const marginV = Math.round(height * (1 - 0.68));
  const emph = new Set(emphasis.map(normText));

  const header = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${width}`,
    `PlayResY: ${height}`,
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Legenda,${font},${size},${white},${white},${outline},&H64000000,0,0,0,0,100,100,0,0,1,${style.outline_px ?? 6},0,2,90,90,${marginV},1`,
    `Style: Tela,${font},${Math.round(size * 0.8)},${white},${white},&H00000000,&H96000000,0,0,0,0,100,100,0,0,3,18,0,8,80,80,250,1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'
  ];

  const events = [];
  const chunks = chunkWords(words, { maxWords: style.max_words_per_line ?? 3 });
  chunks.forEach((chunk, ci) => {
    const nextChunkStart = chunks[ci + 1]?.[0].start ?? Infinity;
    chunk.forEach((w, wi) => {
      const start = w.start;
      let end = chunk[wi + 1]?.start ?? Math.min(w.end + 0.25, nextChunkStart);
      if (end - start < 0.05) end = start + 0.05;
      const text = chunk.map((x, xi) => {
        const t = escapeAss(displayWord(x.word));
        if (xi === wi) return `{\\c${hi}\\fscx112\\fscy112}${t}{\\r}`;
        if (emph.has(normText(x.word))) return `{\\c${hi}}${t}{\\r}`;
        return t;
      }).join(' ');
      events.push(`Dialogue: 1,${assTime(start)},${assTime(end)},Legenda,,0,0,0,,${text}`);
    });
  });

  for (const o of overlays) {
    const start = resolveOverlayTime(o.output_at, duration);
    const end = resolveOverlayTime(o.until, duration);
    if (!(end > start)) continue;
    events.push(`Dialogue: 2,${assTime(start)},${assTime(end)},Tela,,0,0,0,,${escapeAss(o.text)}`);
  }

  return `${[...header, ...events].join('\n')}\n`;
}
