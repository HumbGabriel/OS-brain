// Geração do plano de edição (edit-plan.vN.json + .md) a partir da transcrição e dos silêncios do áudio.
// Funções puras: a leitura de arquivos e a detecção de silêncios ficam no plan-cli.js.
import { splitByPauses, buildSegments, totalDuration } from './timeline.js';

/** Padrões aprovados pelo criador no primeiro Reel (v2). */
export const PLAN_DEFAULTS = Object.freeze({
  output: { width: 1080, height: 1920, fps: 30, video_codec: 'h264', audio_codec: 'aac', audio_sample_rate: 48000, platforms: ['Instagram Reels', 'TikTok', 'YouTube Shorts'] },
  silence: { noiseDb: -38, minDuration: 0.25, minPause: 0.35, marginBefore: 0.06, marginAfter: 0.09, minPiece: 0.3 },
  transitions: { type: 'fade', within_group_seconds: 0.1, between_groups_seconds: 0.2, note: 'soft cut: fusão curta de vídeo (xfade) e áudio (acrossfade)' },
  audio: { highpass_hz: 80, denoise: 'leve (afftdn)', loudness: { integrated_lufs: -14, true_peak_db: -1.5 } },
  captions: { enabled: false, note: 'legendas e títulos são criados pelo criador fora do sistema' }
});

const r3 = (x) => Math.round(x * 1000) / 1000;

/** "0-5.12, 18.3-46.5" ou "1:16.5-1:24.9" → [{ id: 'K1', start, end }, ...] em ordem. */
export function parseKeepRanges(text) {
  const toSeconds = (v) => {
    const parts = String(v).trim().split(':').map(Number);
    if (!parts.length || parts.some((n) => !Number.isFinite(n) || n < 0)) throw new Error(`Tempo inválido: "${v}"`);
    return parts.reduce((acc, n) => acc * 60 + n, 0);
  };
  const ranges = String(text).split(',').map((s) => s.trim()).filter(Boolean).map((r) => {
    const m = /^([0-9:.]+)\s*-\s*([0-9:.]+)$/.exec(r);
    if (!m) throw new Error(`Intervalo inválido: "${r}" (use início-fim, ex.: 18.3-46.5 ou 1:16.5-1:24.9)`);
    const start = toSeconds(m[1]);
    const end = toSeconds(m[2]);
    if (!(end > start)) throw new Error(`Intervalo com fim antes do início: "${r}"`);
    return { start: r3(start), end: r3(end) };
  }).sort((a, b) => a.start - b.start);
  if (!ranges.length) throw new Error('Nenhum intervalo informado em --keep.');
  ranges.forEach((r, i) => {
    if (i && r.start < ranges[i - 1].end) throw new Error(`Intervalos sobrepostos: ${ranges[i - 1].start}-${ranges[i - 1].end} e ${r.start}-${r.end}`);
  });
  return ranges.map((r, i) => ({ id: `K${i + 1}`, ...r }));
}

/** Reagrupa pedaços de um plano anterior (K3.1, K3.2…) nos trechos originais (K3), com rótulos e motivos. */
export function keepsFromPlan(basePlan) {
  const groups = new Map();
  for (const p of basePlan?.edit?.keep ?? []) {
    const id = p.group ?? p.id;
    const g = groups.get(id);
    if (!g) groups.set(id, { id, label: p.label, reason: p.reason, start: p.start, end: p.end });
    else { g.start = Math.min(g.start, p.start); g.end = Math.max(g.end, p.end); }
  }
  return [...groups.values()].sort((a, b) => a.start - b.start);
}

/** Trecho único com toda a fala (do início da primeira palavra ao fim da última). */
export function keepsFromTranscript(words, duration) {
  if (!words.length) throw new Error('A transcrição não tem palavras; informe os trechos com --keep.');
  return [{ id: 'K1', label: 'Fala completa', start: r3(Math.max(0, words[0].start - 0.1)), end: r3(Math.min(duration ?? Infinity, words.at(-1).end + 0.2)) }];
}

export function wordsIn(words, start, end) {
  return words.filter((w) => (w.start + w.end) / 2 >= start && (w.start + w.end) / 2 <= end).map((w) => w.word).join(' ');
}

/** Próxima versão livre: v1, v2… (nunca reutiliza um número existente). */
export function nextVersion(existingFiles) {
  const used = existingFiles.map((f) => /^edit-plan\.v(\d+)\.json$/.exec(f)?.[1]).filter(Boolean).map(Number);
  return `v${used.length ? Math.max(...used) + 1 : 1}`;
}

/** Monta o plano completo. Lança erro se algum pedaço ficar curto demais para a transição. */
export function buildPlan({ project, version, transcript, silences, keeps, basePlan = null, workingCopy, transcriptPath = 'transcript/transcript.json', now = new Date(), settings = {} }) {
  const silence = { ...PLAN_DEFAULTS.silence, ...settings.silence };
  const transitions = { ...PLAN_DEFAULTS.transitions, ...settings.transitions };
  const fps = PLAN_DEFAULTS.output.fps;
  const words = transcript.segments.flatMap((s) => s.words);
  const duration = transcript.audio_duration_seconds ?? null;

  const groups = keeps.map((k) => ({ ...k, label: k.label ?? k.id, text: wordsIn(words, k.start, k.end) }));
  const pieces = splitByPauses(groups, silences, silence).map((p) => ({
    id: p.id, group: p.group, label: p.label, start: p.start, end: p.end, duration: p.duration,
    text: wordsIn(words, p.start, p.end), origem: 'automática (corte de pausas)'
  }));
  const segments = buildSegments(pieces, { transitions, fps });
  const total = totalDuration(segments);
  const keptRaw = groups.reduce((s, g) => s + (g.end - g.start), 0);
  const iso = now.toISOString();

  return {
    schema_version: 1,
    plan_version: version,
    project,
    status: 'rascunho — aguardando revisão humana',
    created_at: iso,
    based_on: basePlan ? `edit-plan.${basePlan.plan_version}.json` : null,
    source: {
      ...(basePlan?.source ?? {}),
      working_copy: workingCopy,
      transcript: transcriptPath,
      duration_seconds: duration,
      timeline: 'Tempos de "keep" e "zooms" na linha do tempo da cópia de trabalho.'
    },
    linked_note: basePlan?.linked_note ?? null,
    output: { ...PLAN_DEFAULTS.output, estimated_duration_seconds: total },
    edit: {
      groups: groups.map(({ id, label, start, end, text, reason }) => ({ id, label, start, end, duration: r3(end - start), text, ...(reason ? { reason } : {}) })),
      keep: pieces,
      silence_detection: { ...silence, silences_found: silences.length, pauses_removed_seconds: r3(keptRaw - pieces.reduce((s, p) => s + p.duration, 0)) }
    },
    transitions,
    captions: { ...(basePlan?.captions ?? {}), ...PLAN_DEFAULTS.captions },
    on_screen_text: [],
    zooms: basePlan?.zooms ?? [],
    music: basePlan?.music ?? { enabled: false, recommendation: 'Adicionar a música no app ao publicar (licença).' },
    audio: { ...PLAN_DEFAULTS.audio, ...(basePlan?.audio ?? {}) },
    image: basePlan?.image ?? { mirror_fix_hflip: false },
    decisions: [],
    renders: [],
    review_checklist: [
      'Conferir os trechos (grupos) mantidos e o texto de cada um.',
      'Remover retomadas/erros: editar edit.groups ou gerar de novo com --keep.',
      'Conferir os zooms (opcional).',
      `Simular: npm run video:render -- "video-projects\\${project}" --plan edit-plan.${version}.json --dry-run`
    ]
  };
}

const fmt = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;

export function formatPlanMarkdown(plan) {
  const segs = buildSegments(plan.edit.keep, { transitions: plan.transitions, fps: plan.output.fps });
  return [
    `# Plano de edição ${plan.plan_version} — ${plan.project}`,
    '',
    `Status: **${plan.status}** · Duração estimada: **${fmt(plan.output.estimated_duration_seconds)}**`,
    plan.based_on ? `Baseado em: ${plan.based_on}` : '',
    plan.linked_note ? `Roteiro ligado: ${plan.linked_note.title} (${plan.linked_note.id})` : '',
    `Pausas removidas: ${plan.edit.silence_detection.pauses_removed_seconds} s · Transições: ${plan.transitions.within_group_seconds} s (pausas) / ${plan.transitions.between_groups_seconds} s (entre trechos) · Legendas: ${plan.captions.enabled ? 'sim' : 'não'}`,
    '',
    '## Trechos',
    '',
    '| Trecho | Original | Texto |',
    '|---|---|---|',
    ...plan.edit.groups.map((g) => `| ${g.id} ${g.label && g.label !== g.id ? `(${g.label})` : ''} | ${fmt(g.start)}–${fmt(g.end)} | ${g.text.replace(/\|/g, '/')} |`),
    '',
    `## Pedaços após o corte de pausas (${segs.length})`,
    '',
    '| Pedaço | Original | No vídeo | Dur. | Transição |',
    '|---|---|---|---|---|',
    ...segs.map((s) => `| ${s.id} | ${fmt(s.start)}–${fmt(s.end)} | ${fmt(s.output_start)} | ${s.duration.toFixed(2)} s | ${s.transition_in ? `${s.transition_in} s` : '—'} |`),
    '',
    '## Checklist de revisão',
    '',
    ...plan.review_checklist.map((c) => `- [ ] ${c}`),
    ''
  ].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
}
