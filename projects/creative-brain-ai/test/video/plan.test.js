// Testes da geração de planos (video:plan). Sem vídeos pessoais.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  PLAN_DEFAULTS, parseKeepRanges, keepsFromPlan, keepsFromTranscript, nextVersion, buildPlan, formatPlanMarkdown,
  renderProject, resolveTool
} from '../../src/video/index.js';
import { main as planCli } from '../../src/video/plan-cli.js';

const W = (start, end, word) => ({ start, end, word, probability: 0.9 });
const transcript = {
  audio_duration_seconds: 20,
  segments: [{ words: [W(0.5, 1, 'Toda'), W(1, 1.5, 'vez.'), W(3, 3.5, 'pausa'), W(3.5, 4, 'antes.'), W(10, 10.5, 'outra'), W(10.5, 11, 'parte.'), W(15, 15.5, 'fim.')] }]
};

test('padrões aprovados no primeiro Reel', () => {
  assert.equal(PLAN_DEFAULTS.captions.enabled, false);
  assert.equal(PLAN_DEFAULTS.silence.minPause, 0.35);
  assert.equal(PLAN_DEFAULTS.transitions.within_group_seconds, 0.1);
  assert.equal(PLAN_DEFAULTS.transitions.between_groups_seconds, 0.2);
  assert.ok(Object.isFrozen(PLAN_DEFAULTS));
});

test('parseKeepRanges aceita segundos e m:ss, ordena e valida', () => {
  assert.deepEqual(parseKeepRanges('18.3-46.5, 0-5.12, 1:16.5-1:24.9'), [
    { id: 'K1', start: 0, end: 5.12 }, { id: 'K2', start: 18.3, end: 46.5 }, { id: 'K3', start: 76.5, end: 84.9 }
  ]);
  assert.throws(() => parseKeepRanges('5-2'), /fim antes do início/);
  assert.throws(() => parseKeepRanges('0-5,4-8'), /sobrepostos/);
  assert.throws(() => parseKeepRanges('abc'), /Intervalo inválido/);
  assert.throws(() => parseKeepRanges(''), /Nenhum intervalo/);
});

test('keepsFromPlan reagrupa pedaços e preserva rótulos; keepsFromTranscript cobre a fala', () => {
  const base = { edit: { keep: [
    { id: 'K1', label: 'Gancho', start: 0.3, end: 5.1 },
    { id: 'K2.1', group: 'K2', label: 'Cena', start: 5.6, end: 12.8 },
    { id: 'K2.2', group: 'K2', label: 'Cena', start: 13.2, end: 17.9 }
  ] } };
  assert.deepEqual(keepsFromPlan(base).map((k) => [k.id, k.label, k.start, k.end]), [['K1', 'Gancho', 0.3, 5.1], ['K2', 'Cena', 5.6, 17.9]]);
  assert.deepEqual(keepsFromTranscript(transcript.segments[0].words, 20), [{ id: 'K1', label: 'Fala completa', start: 0.4, end: 15.7 }]);
  assert.throws(() => keepsFromTranscript([], 10), /não tem palavras/);
});

test('nextVersion nunca reutiliza números', () => {
  assert.equal(nextVersion([]), 'v1');
  assert.equal(nextVersion(['edit-plan.v1.json', 'edit-plan.v2.md', 'edit-plan.v2.json', 'outro.json']), 'v3');
  assert.equal(nextVersion(['edit-plan.v9.json', 'edit-plan.v10.json']), 'v11');
});

test('buildPlan corta pausas, aplica transições e registra textos e origem', () => {
  const silences = [{ start: 1.6, end: 2.9 }, { start: 4.1, end: 9.9 }];
  const keeps = parseKeepRanges('0.4-4.2,9.9-11.2');
  const base = { plan_version: 'v1', linked_note: { id: 'rot-x', title: 'Roteiro X' }, zooms: [{ at: 0.6, until: 1, scale: 1.1 }], source: { original: 'C:\\orig.MOV' } };
  const plan = buildPlan({ project: 'p', version: 'v2', transcript, silences, keeps, basePlan: base, workingCopy: 'work/w.mp4', now: new Date('2026-11-17T12:00:00Z') });
  assert.equal(plan.plan_version, 'v2');
  assert.equal(plan.based_on, 'edit-plan.v1.json');
  assert.equal(plan.linked_note.id, 'rot-x');
  assert.equal(plan.source.original, 'C:\\orig.MOV');
  assert.equal(plan.captions.enabled, false);
  assert.deepEqual(plan.on_screen_text, []);
  assert.deepEqual(plan.edit.keep.map((p) => p.id), ['K1.1', 'K1.2', 'K2']);
  assert.equal(plan.edit.keep[0].text, 'Toda vez.');
  assert.equal(plan.edit.groups[1].text, 'outra parte.');
  assert.ok(plan.edit.silence_detection.pauses_removed_seconds > 1);
  assert.equal(plan.zooms.length, 1);
  const md = formatPlanMarkdown(plan);
  assert.match(md, /# Plano de edição v2 — p/);
  assert.match(md, /Roteiro ligado: Roteiro X/);
  assert.match(md, /\| K1\.2 \|/);
  assert.ok(!/\n\n\n/.test(md), 'sem linhas em branco duplicadas');
});

function makeProject(dir, { ffmpeg } = {}) {
  const proj = path.join(dir, 'reel teste & (3)');
  fs.mkdirSync(path.join(proj, 'work'), { recursive: true });
  fs.mkdirSync(path.join(proj, 'transcript'), { recursive: true });
  const video = path.join(proj, 'work', 'trabalho.mp4');
  if (ffmpeg) {
    execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=1080x1920:rate=30',
      '-f', 'lavfi', '-i', "aevalsrc='if(between(t,1.6,2.9)+between(t,4.1,9.9),0,0.5*sin(2*PI*440*t))':s=48000:d=12", '-t', '12',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', `file:${video}`], { windowsHide: true });
  } else {
    fs.writeFileSync(video, 'x');
  }
  fs.writeFileSync(path.join(proj, 'transcript', 'transcript.json'), JSON.stringify({ ...transcript, audio_duration_seconds: 12 }));
  return proj;
}

test('CLI: simulação não grava; gravação cria v1 e depois v2 sem sobrescrever', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'creative-brain-plan-'));
  try {
    const proj = makeProject(dir);
    const fakeDetect = async () => [{ start: 1.6, end: 2.9 }, { start: 4.1, end: 9.9 }];
    const io = (outs) => ({ env: { FFMPEG_PATH: process.execPath }, out: (m) => outs.push(m), err: (m) => outs.push(`ERR ${m}`), detect: fakeDetect, now: new Date('2026-11-17T12:00:00Z') });
    const outs = [];
    assert.equal(await planCli([proj, '--dry-run'], io(outs)), 0, outs.join('\n'));
    assert.match(outs[0], /SIMULAÇÃO/);
    assert.ok(!fs.readdirSync(proj).some((f) => f.startsWith('edit-plan')));

    assert.equal(await planCli([proj], io(outs)), 0, outs.join('\n'));
    assert.ok(fs.existsSync(path.join(proj, 'edit-plan.v1.json')) && fs.existsSync(path.join(proj, 'edit-plan.v1.md')));
    const v1 = JSON.parse(fs.readFileSync(path.join(proj, 'edit-plan.v1.json'), 'utf8'));
    assert.equal(v1.edit.groups[0].label, 'Fala completa');

    assert.equal(await planCli([proj, '--keep', '0.4-4.2,9.9-11.2', '--from-plan', 'edit-plan.v1.json'], io(outs)), 0, outs.join('\n'));
    const v2 = JSON.parse(fs.readFileSync(path.join(proj, 'edit-plan.v2.json'), 'utf8'));
    assert.equal(v2.based_on, 'edit-plan.v1.json');
    assert.equal(v2.edit.groups.length, 2);

    const before = fs.readFileSync(path.join(proj, 'edit-plan.v1.json'), 'utf8');
    assert.equal(await planCli([proj, '--from-plan', 'edit-plan.v1.json'], io(outs)), 0);
    assert.ok(fs.existsSync(path.join(proj, 'edit-plan.v3.json')), 'cria v3, nunca sobrescreve');
    assert.equal(fs.readFileSync(path.join(proj, 'edit-plan.v1.json'), 'utf8'), before);

    assert.equal(await planCli([proj, '--from-plan', '../fora.json'], io(outs)), 2, 'recusa caminho fora do projeto');
    assert.equal(await planCli([proj, '--keep'], io(outs)), 2);
    assert.equal(await planCli([], io(outs)), 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('integração: video:plan com silêncios reais + render do plano gerado', async (t) => {
  let ffmpeg;
  try { ffmpeg = resolveTool('ffmpeg'); resolveTool('ffprobe'); } catch { t.skip('FFmpeg não encontrado'); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'creative-brain-plan-'));
  try {
    const proj = makeProject(dir, { ffmpeg });
    const outs = [];
    const code = await planCli([proj, '--keep', '0.4-4.2,9.9-11.2'], { env: process.env, out: (m) => outs.push(m), err: (m) => outs.push(`ERR ${m}`) });
    assert.equal(code, 0, outs.join('\n'));
    const plan = JSON.parse(fs.readFileSync(path.join(proj, 'edit-plan.v1.json'), 'utf8'));
    assert.ok(plan.edit.keep.length >= 3, `pausa real dividiu o trecho: ${plan.edit.keep.map((p) => p.id)}`);
    const job = await renderProject(proj, { planFile: 'edit-plan.v1.json' });
    assert.equal(job.executed, true);
    assert.ok(fs.statSync(job.output).size > 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
