// Converte a especificação de legendas (captions.vN.json) em ASS com duas camadas por beat:
// camada 0 = sombra difusa deslocada; camada 1 = texto com contorno, revelação e palavra ativa.
import { assColor, assTime, escapeAss } from '../captions.js';
import { blockMotion, revealTag, activeColorTag } from './motion.js';
import { SAFE_AREA } from './layout.js';

const alphaHex = (opacity) => Math.round((1 - Math.min(1, Math.max(0, opacity))) * 255).toString(16).padStart(2, '0').toUpperCase();

function wordTags(word, beat, cfg, preset, layer) {
  const tags = [];
  const size = word.keyword ? beat.keyword_size : beat.size;
  tags.push(`{\\fs${size}}`);
  if (layer === 'shadow') {
    if (cfg.word_reveal) tags.push(revealTag(word.start, beat.start, { targetAlpha: alphaHex(preset.shadow.alpha) }));
    return tags.join('');
  }
  // Dentro de caixa, só a cor do texto (destaque sobre a caixa perde contraste).
  if (word.keyword && !cfg.box) tags.push(`{\\1c${assColor(preset.colors[cfg.keyword_color ?? 'accent'])}}`);
  else if (cfg.box) tags.push(`{\\1c${assColor(preset.colors.text)}}`);
  else if (cfg.active_word) tags.push(activeColorTag(word.start, word.end, beat.start, { base: assColor(preset.colors.text), active: assColor(preset.colors.active) }));
  else tags.push(`{\\1c${assColor(preset.colors.text)}}`);
  if (cfg.word_reveal) tags.push(revealTag(word.start, beat.start));
  return tags.join('');
}

function beatText(beat, cfg, preset, layer) {
  // A palavra ativa fica acesa só até a próxima começar (o Whisper às vezes sobrepõe palavras vizinhas).
  const flat = beat.lines.flat();
  const nextStart = new Map(flat.map((w, i) => [w, flat[i + 1]?.start ?? Infinity]));
  return beat.lines
    .map((line) => line.map((w) => {
      const word = { ...w, end: Math.min(w.end, Math.max(w.start + 0.06, nextStart.get(w) - 0.02)) };
      return `${wordTags(word, beat, cfg, preset, layer)}${escapeAss(w.text)}`;
    }).join(' '))
    .join('\\N');
}

/** Estilo opcional de caixa sólida (para modos com `box`). No libass, a caixa usa a cor de contorno. */
function boxStyle(preset) {
  const box = Object.values(preset.modes).find((m) => m.box)?.box;
  if (!box) return [];
  const color = assColor(box.color);
  return [`Style: Caixa,${preset.font.family},64,${assColor(preset.colors.text)},${assColor(preset.colors.text)},${color},${color},0,0,0,0,100,100,0,0,3,${box.padding},0,5,0,0,0,1`];
}

export function specToAss(spec, preset) {
  const c = preset.colors;
  const header = [
    '[Script Info]',
    `; MOTION CAPTIONS ENGINE · preset ${preset.name} · plano ${spec.plan}`,
    'ScriptType: v4.00+',
    `PlayResX: ${SAFE_AREA.width}`,
    `PlayResY: ${SAFE_AREA.height}`,
    'WrapStyle: 2',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Texto,${preset.font.family},64,${assColor(c.text)},${assColor(c.text)},${assColor(c.stroke)},&H00000000,0,0,0,0,100,100,0,0,1,${preset.stroke.width},0,5,0,0,0,1`,
    `Style: Sombra,${preset.font.family},64,${assColor(c.shadow)},${assColor(c.shadow)},${assColor(c.shadow)},&H00000000,0,0,0,0,100,100,0,0,1,${preset.stroke.width + 2},0,5,0,0,0,1`,
    ...boxStyle(preset),
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'
  ];
  const events = [];
  for (const beat of spec.beats) {
    const cfg = preset.modes[beat.mode];
    const durationMs = Math.round((beat.end - beat.start) * 1000);
    const common = { entry: cfg.entry, exit: cfg.exit, x: beat.x, y: beat.y, durationMs };
    if (cfg.box) {
      // Caixa sólida (BorderStyle 3): uma camada só; a cor da caixa vem do contorno do estilo "Caixa".
      const head = blockMotion(common).replace('{', `{\\bord${cfg.box.padding}`);
      events.push(`Dialogue: 1,${assTime(beat.start)},${assTime(beat.end)},Caixa,${beat.mode},0,0,0,,${head}${beatText(beat, cfg, preset, 'main')}`);
      continue;
    }
    const shadowAlpha = alphaHex(preset.shadow.alpha);
    const shadowHead = blockMotion({ ...common, dy: preset.shadow.offset_y }).replace('{', `{\\blur${preset.shadow.blur}\\alpha&H${shadowAlpha}&`);
    events.push(`Dialogue: 0,${assTime(beat.start)},${assTime(beat.end)},Sombra,${beat.mode},0,0,0,,${shadowHead}${beatText(beat, cfg, preset, 'shadow')}`);
    const mainHead = blockMotion(common).replace('{', '{\\blur0.6');
    events.push(`Dialogue: 1,${assTime(beat.start)},${assTime(beat.end)},Texto,${beat.mode},0,0,0,,${mainHead}${beatText(beat, cfg, preset, 'main')}`);
  }
  return `${[...header, ...events].join('\n')}\n`;
}
