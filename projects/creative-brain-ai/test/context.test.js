// Creative Context Engine: validação, origem das informações e bloco de contexto para módulos criativos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadContext, validateContext, buildCreativeBrief, latestAudience, contrastRatio, CONTEXT_DIR, PROVENANCES } from '../src/context/index.js';
import { main as contextCli } from '../src/context/context-cli.js';

// Os testes usam só o contexto FICTÍCIO de context/examples/. O contexto real do criador é privado (fora do Git).
const EXAMPLES = path.join(CONTEXT_DIR, 'examples');
const AUD = 'instagram-2026-01-15.json';
const PAL = 'palette-2026-01-15.json';

function copyContext() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'creative-brain-ctx-'));
  fs.cpSync(EXAMPLES, dir, { recursive: true });
  return dir;
}
const edit = (file, fn) => { const d = JSON.parse(fs.readFileSync(file, 'utf8')); fn(d); fs.writeFileSync(file, JSON.stringify(d)); };

test('o contexto de exemplo é válido e usa só origens conhecidas', () => {
  const ctx = loadContext(EXAMPLES);
  assert.deepEqual(validateContext(ctx), []);
  assert.deepEqual(PROVENANCES, ['observado', 'declarado', 'preferencia-aprovada', 'proposta']);
  assert.equal(ctx.identity.provenance, 'declarado');
  assert.ok(ctx.preferences.entries.every((e) => e.provenance === 'preferencia-aprovada'));
  assert.equal(ctx.proposals.find((p) => p.kind === 'palette-proposal').status, 'pendente');
});

test('retrato de audiência: datado, observado, com declaração separada e regras de uso', () => {
  const aud = latestAudience(loadContext(EXAMPLES));
  assert.equal(aud.recorded_at, '2026-01-15');
  assert.match(aud.validity, /Não tratar como característica permanente/);
  assert.equal(aud.observed.provenance, 'observado');
  assert.equal(aud.observed.views_30d, 42000);
  assert.equal(aud.observed.gender_percent.homens + aud.observed.gender_percent.mulheres, 100);
  const publico = aud.declared.find((d) => /estudantes/.test(d.statement));
  assert.equal(publico.provenance, 'declarado');
  assert.match(publico.basis, /não é inferência estatística/);
  assert.ok(publico.usage_constraints.some((u) => /Não presumir renda/.test(u)));
});

test('preferências anteriores preservadas e conflitos registrados como tensões, sem sobrescrever', () => {
  const { preferences } = loadContext(EXAMPLES);
  const ids = preferences.entries.map((e) => e.id);
  for (const id of ['pref-2026-01-10-tom', 'pref-2026-01-12-edicao', 'pref-2026-01-20-edicao-v2', 'pref-2026-01-21-legendas']) assert.ok(ids.includes(id), id);
  assert.equal(preferences.entries.find((e) => e.id === 'pref-2026-01-20-edicao-v2').supersedes, 'pref-2026-01-12-edicao', 'a preferência antiga continua no histórico');
  const pausas = preferences.tensions.find((t) => t.id === 'tensao-2026-01-21-pausas');
  assert.equal(pausas.status, 'aberta');
  assert.match(pausas.proposal, /regra aprovada de corte continua valendo/);
});

test('validador detecta erros de origem, datas, percentuais, duplicatas e propostas sem decisão', () => {
  const dir = copyContext();
  try {
    edit(path.join(dir, 'creator', 'identity.json'), (d) => { d.provenance = 'observado'; });
    edit(path.join(dir, 'creator', 'preferences-history.json'), (d) => {
      d.entries.push({ ...d.entries[0] });
      d.entries.push({ id: 'nova', provenance: 'preferencia-aprovada', approved_at: '2026-11-19', supersedes: 'inexistente' });
    });
    edit(path.join(dir, 'audience', AUD), (d) => { d.observed.gender_percent.homens = 70; d.observed.age_percent['55+'] = 40; delete d.declared[0].basis; });
    edit(path.join(dir, 'proposals', PAL), (d) => { d.status = 'aprovada'; d.colors[0].hex = 'preto'; });
    fs.copyFileSync(path.join(dir, 'audience', AUD), path.join(dir, 'audience', 'copia.json'));
    const errs = validateContext(loadContext(dir)).join('\n');
    for (const expected of ['identity.provenance', 'preferência duplicada', 'supersedes', 'gênero deve somar', 'faixas etárias', 'sem "basis"', 'exige decision.by', 'cor inválida', 'retrato duplicado', 'nome do arquivo']) {
      assert.ok(errs.includes(expected), `faltou: ${expected}\n${errs}`);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('retratos novos não substituem os antigos: o mais recente vigora e o histórico fica', () => {
  const dir = copyContext();
  try {
    const newer = JSON.parse(fs.readFileSync(path.join(dir, 'audience', AUD), 'utf8'));
    newer.recorded_at = '2026-02-15';
    newer.observed.views_30d = 200000;
    fs.writeFileSync(path.join(dir, 'audience', 'instagram-2026-02-15.json'), JSON.stringify(newer));
    const ctx = loadContext(dir);
    assert.deepEqual(validateContext(ctx), []);
    assert.equal(ctx.audience.length, 2);
    assert.equal(latestAudience(ctx).observed.views_30d, 200000);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('bloco criativo separa observado, declarado, preferências e propostas', () => {
  const brief = buildCreativeBrief(loadContext(EXAMPLES), { purpose: 'legenda-post' });
  const order = ['[DECLARADO pelo criador em 2026-01-10]', '[OBSERVADO — retrato de instagram, últimos 30 dias até 2026-01-15; não é característica permanente]',
    '[DECLARADO pelo criador — não estatístico] Público formado principalmente por estudantes e pessoas que cozinham em casa.', '[PREFERÊNCIAS APROVADAS — vigentes]', '[PROPOSTAS PENDENTES — não aplicar como regra]'];
  let last = -1;
  for (const label of order) { const i = brief.indexOf(label); assert.ok(i > last, label); last = i; }
  assert.ok(brief.includes('Portugal 61,5%') && brief.includes('25-34 40,0%') && brief.includes('42.000'));
  assert.ok(!brief.includes('cortar pausas ≥ 0,5 s'), 'preferência substituída (supersedes) não aparece como vigente');
  assert.ok(!brief.includes('Direção de edição'), 'legenda de post não recebe regras de edição');
  assert.ok(buildCreativeBrief(loadContext(EXAMPLES), { purpose: 'legendas-video' }).includes('Legendas dinâmicas com hierarquia semântica.'));
});

test('contraste WCAG da paleta proposta', () => {
  assert.equal(contrastRatio('#F5F1E8', '#101114'), 16.75);
  assert.equal(contrastRatio('#D7A34A', '#101114'), 8.3);
  assert.ok(contrastRatio('#9D3434', '#101114') < 3, 'vinho não serve como texto sobre escuro');
  assert.ok(contrastRatio('#F5F1E8', '#9D3434') > 4.5, 'off-white sobre caixa vinho é legível');
});

test('CLI context:check: válido, brief e erro de uso', () => {
  const outs = [];
  const io = { out: (m) => outs.push(m), err: (m) => outs.push(`ERR ${m}`), dir: EXAMPLES };
  assert.equal(contextCli([], io), 0);
  assert.match(outs[0], /^CONTEXTO VÁLIDO/);
  assert.equal(contextCli(['--brief', 'roteiro'], io), 0);
  assert.match(outs.at(-1), /CONTEXTO DA MARCA \(finalidade: roteiro\)/);
  assert.equal(contextCli(['--brief', 'outro'], io), 2);
});
