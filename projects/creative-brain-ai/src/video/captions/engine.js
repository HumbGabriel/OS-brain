// MOTION CAPTIONS ENGINE — monta a especificação reproduzível das legendas a partir do plano + transcrição + preset.
import { buildSegments } from '../timeline.js';
import { mapZooms } from '../render.js';
import { buildTokens, displayText } from './tokens.js';
import { buildBeats, splitLines } from './phrasing.js';
import { chooseMode } from './modes.js';
import { placeBlock, fitSize, SAFE_AREA } from './layout.js';

export const ENGINE_VERSION = 'motion-captions/fase-1';

export function buildCaptionSpec({ plan, transcript, preset, project, now = new Date() }) {
  const segments = buildSegments(plan.edit.keep, { transitions: plan.transitions, fps: plan.output?.fps ?? 30 });
  const zooms = mapZooms(plan.zooms ?? [], segments);
  const tokens = buildTokens(transcript, plan);
  const conv = preset.modes.conversacao;
  const t = preset.timing ?? {};
  const rawBeats = buildBeats(tokens, {
    maxChars: conv.max_chars_per_line, maxLines: conv.max_lines,
    maxGap: t.max_gap, maxDuration: t.max_duration, minDuration: t.min_beat, leadIn: t.lead_in, hold: t.hold
  });

  const emphasis = plan.captions?.emphasis_words ?? [];
  const beats = rawBeats.map((b) => {
    const { mode, keywords } = chooseMode(b, { zooms, emphasis });
    const cfg = preset.modes[mode];
    const words = b.words.map((w, i) => ({
      text: displayText(w.raw, cfg.casing),
      start: w.start, end: w.end,
      keyword: keywords.includes(i),
      lowConfidence: w.lowConfidence
    }));
    const lines = splitLines(words, { maxChars: cfg.max_chars_per_line, maxLines: cfg.max_lines });
    const lineTexts = lines.map((l) => l.map((w) => w.text).join(' '));
    const size = fitSize(lineTexts, cfg.size);
    const keywordSize = cfg.keyword_size ? fitSize(lineTexts, cfg.keyword_size) : size;
    const pos = placeBlock({ y: cfg.y, lines: lines.length, size: Math.max(size, keywordSize) });
    return {
      id: b.id, start: b.start, end: b.end, mode,
      entry: cfg.entry, exit: cfg.exit,
      x: pos.x, y: pos.y, size, keyword_size: keywordSize,
      lines
    };
  });

  const byMode = Object.fromEntries(['conversacao', 'enfase', 'impacto'].map((m) => [m, beats.filter((b) => b.mode === m).length]));
  return {
    schema_version: 1,
    engine: ENGINE_VERSION,
    project,
    plan: plan.plan_version,
    preset: preset.name,
    created_at: now.toISOString(),
    safe_area: SAFE_AREA,
    stats: {
      beats: beats.length,
      by_mode: byMode,
      words: tokens.length,
      low_confidence_words: tokens.filter((w) => w.lowConfidence).length
    },
    beats
  };
}
