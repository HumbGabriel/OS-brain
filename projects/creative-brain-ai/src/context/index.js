// Creative Context Engine: carrega, valida e resume o contexto da marca (pasta context/).
// Cada informação mantém sua origem: observado, declarado, preferencia-aprovada ou proposta.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CONTEXT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'context');
export const PROVENANCES = Object.freeze(['observado', 'declarado', 'preferencia-aprovada', 'proposta']);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const HEX = /^#[0-9a-f]{6}$/i;

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const listJson = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : []);

/** Carrega todo o contexto. Retratos de audiência e propostas vêm ordenados por data (mais recente por último). */
export function loadContext(dir = CONTEXT_DIR) {
  const identity = readJson(path.join(dir, 'creator', 'identity.json'));
  const preferences = readJson(path.join(dir, 'creator', 'preferences-history.json'));
  const audience = listJson(path.join(dir, 'audience')).map((f) => ({ file: f, ...readJson(path.join(dir, 'audience', f)) }))
    .sort((a, b) => a.recorded_at.localeCompare(b.recorded_at));
  const proposals = listJson(path.join(dir, 'proposals')).map((f) => ({ file: f, ...readJson(path.join(dir, 'proposals', f)) }));
  return { identity, preferences, audience, proposals };
}

/** Razão de contraste WCAG entre duas cores #RRGGBB. */
export function contrastRatio(a, b) {
  const lum = (hex) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const [x, y] = [lum(a), lum(b)];
  return Math.round(((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)) * 100) / 100;
}

/** Valida consistência. Devolve a lista de problemas (vazia = válido). */
export function validateContext(ctx) {
  const errs = [];
  const id = ctx.identity;
  if (id?.provenance !== 'declarado') errs.push('identity.provenance deve ser "declarado"');
  if (!ISO_DATE.test(id?.declared_at ?? '')) errs.push('identity.declared_at ausente/inválida');
  for (const k of ['positioning', 'communication_principle', 'editorial_direction', 'editing_direction', 'visual_identity', 'guardrails']) {
    if (!id?.[k]) errs.push(`identity.${k} ausente`);
  }

  const ids = new Set();
  for (const e of ctx.preferences?.entries ?? []) {
    if (ids.has(e.id)) errs.push(`preferência duplicada: ${e.id}`);
    ids.add(e.id);
    if (e.provenance !== 'preferencia-aprovada') errs.push(`${e.id}: provenance deve ser "preferencia-aprovada"`);
    if (!ISO_DATE.test(e.approved_at ?? '')) errs.push(`${e.id}: approved_at inválida`);
    if (e.supersedes && !ids.has(e.supersedes)) errs.push(`${e.id}: supersedes aponta para preferência inexistente ou posterior (${e.supersedes})`);
  }
  for (const t of ctx.preferences?.tensions ?? []) {
    if (!['aberta', 'resolvida', 'informativa'].includes(t.status)) errs.push(`${t.id}: status inválido`);
    if (t.provenance !== 'proposta') errs.push(`${t.id}: a proposta de resolução deve ter provenance "proposta"`);
  }

  const seen = new Set();
  for (const a of ctx.audience ?? []) {
    const key = `${a.platform}-${a.recorded_at}`;
    if (seen.has(key)) errs.push(`retrato duplicado: ${key}`);
    seen.add(key);
    if (!ISO_DATE.test(a.recorded_at ?? '')) errs.push(`${a.file}: recorded_at inválida`);
    if (a.file && a.file !== `${a.platform}-${a.recorded_at}.json`) errs.push(`${a.file}: nome do arquivo deve ser ${a.platform}-${a.recorded_at}.json`);
    if (!a.period?.description || !a.validity) errs.push(`${a.file}: retrato precisa de período e validade`);
    const o = a.observed ?? {};
    if (o.provenance !== 'observado') errs.push(`${a.file}: observed.provenance deve ser "observado"`);
    const pct = (v) => typeof v === 'number' && v >= 0 && v <= 100;
    const gender = Object.values(o.gender_percent ?? {});
    if (!gender.every(pct) || Math.abs(gender.reduce((s, v) => s + v, 0) - 100) > 0.5) errs.push(`${a.file}: gênero deve somar ~100%`);
    const ages = Object.values(o.age_percent ?? {});
    if (!ages.every(pct) || ages.reduce((s, v) => s + v, 0) > 100.5) errs.push(`${a.file}: faixas etárias somam mais de 100%`);
    for (const k of ['top_country', 'top_language']) if (o[k] && !pct(o[k].percent)) errs.push(`${a.file}: ${k}.percent inválido`);
    for (const d of a.declared ?? []) {
      if (d.provenance !== 'declarado') errs.push(`${a.file}: informação declarada sem provenance "declarado"`);
      if (!d.basis) errs.push(`${a.file}: declaração sem "basis"`);
    }
  }

  for (const p of ctx.proposals ?? []) {
    if (p.provenance !== 'proposta') errs.push(`${p.file}: provenance deve ser "proposta"`);
    if (!['pendente', 'aprovada', 'rejeitada'].includes(p.status)) errs.push(`${p.file}: status inválido`);
    if (p.status !== 'pendente' && !p.decision?.by) errs.push(`${p.file}: status "${p.status}" exige decision.by e decision.at`);
    for (const c of p.colors ?? []) if (!HEX.test(c.hex)) errs.push(`${p.file}: cor inválida ${c.hex}`);
  }
  return errs;
}

export function latestAudience(ctx, platform = 'instagram') {
  return [...(ctx.audience ?? [])].reverse().find((a) => a.platform === platform) ?? null;
}

/**
 * Bloco de contexto para módulos criativos (roteiro, legenda de post, legendas de vídeo).
 * Separa explicitamente fatos observados (com data), declarações do criador, preferências aprovadas e propostas.
 */
export function buildCreativeBrief(ctx, { purpose = 'legenda-post', platform = 'instagram' } = {}) {
  const id = ctx.identity;
  const aud = latestAudience(ctx, platform);
  const lines = [
    `CONTEXTO DA MARCA (finalidade: ${purpose})`,
    '',
    `[DECLARADO pelo criador em ${id.declared_at}]`,
    `Posicionamento: ${id.positioning.statement}`,
    `Princípio: ${id.communication_principle}`,
    'Direção editorial:', ...id.editorial_direction.map((d) => `- ${d}`),
    'Regras invioláveis:', ...id.guardrails.map((g) => `- ${g}`)
  ];
  if (purpose === 'legendas-video' || purpose === 'edicao') {
    lines.push('Direção de edição:', ...id.editing_direction.map((d) => `- ${d}`));
    lines.push(`Identidade visual: ${id.visual_identity.aesthetic.join(', ')}; evitar ${id.visual_identity.avoid.join(', ')}.`);
  }
  if (aud) {
    const o = aud.observed;
    const pct = (v) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
    lines.push('', `[OBSERVADO — retrato de ${aud.platform}, ${aud.period.description} até ${aud.recorded_at}; não é característica permanente]`,
      `Visualizações: ${o.views_30d.toLocaleString('pt-BR')} · ${o.top_country.name} ${pct(o.top_country.percent)} · ${o.top_language.name} ${pct(o.top_language.percent)}`,
      `Gênero: ${Object.entries(o.gender_percent).map(([k, v]) => `${k} ${pct(v)}`).join(', ')}`,
      `Idade: ${Object.entries(o.age_percent).map(([k, v]) => `${k} ${pct(v)}`).join(', ')}`);
    for (const d of aud.declared ?? []) {
      lines.push(`[DECLARADO pelo criador — não estatístico] ${d.statement}`, ...d.usage_constraints.map((u) => `- ${u}`));
    }
  }
  const prefs = (ctx.preferences.entries ?? []).filter((e) => !(ctx.preferences.entries ?? []).some((x) => x.supersedes === e.id));
  lines.push('', '[PREFERÊNCIAS APROVADAS — vigentes]', ...prefs.map((p) => `- (${p.approved_at}, ${p.area}) ${Array.isArray(p.value) ? p.value.join('; ') : JSON.stringify(p.value)}`));
  const open = (ctx.preferences.tensions ?? []).filter((t) => t.status === 'aberta');
  if (open.length) lines.push('', '[TENSÕES EM ABERTO — seguir a preferência aprovada até decisão do criador]', ...open.map((t) => `- ${t.proposal}`));
  const pending = (ctx.proposals ?? []).filter((p) => p.status === 'pendente');
  if (pending.length) lines.push('', '[PROPOSTAS PENDENTES — não aplicar como regra]', ...pending.map((p) => `- ${p.kind} de ${p.proposed_at}: ${(p.colors ?? []).map((c) => `${c.name} ${c.hex}`).join(', ')}`));
  return lines.join('\n');
}
