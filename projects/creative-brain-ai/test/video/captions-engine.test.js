// MOTION CAPTIONS ENGINE — fase 1. Sem vídeos pessoais; integração com vídeo sintético (pulada sem FFmpeg).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { displayText, buildTokens, mapWordsByOverlap } from '../../src/video/captions/tokens.js';
import { buildBeats, splitLines, isWeak } from '../../src/video/captions/phrasing.js';
import { chooseMode } from '../../src/video/captions/modes.js';
import { SAFE_AREA, placeBlock, fitSize, safeCenterX } from '../../src/video/captions/layout.js';
import { blockMotion, revealTag, activeColorTag } from '../../src/video/captions/motion.js';
import { loadPreset, listPresets, validatePreset } from '../../src/video/captions/presets.js';
import { buildCaptionSpec } from '../../src/video/captions/engine.js';
import { specToAss } from '../../src/video/captions/ass-writer.js';
import { buildPreviewArgs, buildContactSheetArgs, buildBurnArgs, parsePreviewRange } from '../../src/video/captions/preview.js';
import { main as captionsCli, nextCaptionVersion } from '../../src/video/captions-cli.js';
import { buildSegments, applyCorrections } from '../../src/video/timeline.js';
import { resolveTool, probeVideo } from '../../src/video/index.js';

const W = (start, end, text, extra = {}) => ({ start, end, text, raw: text, group: 'K1', endsSentence: /[.!?]$/.test(text), ...extra });

// ---------- Texto e acentuação ----------

test('displayText: NFC, pontuação e caixa alta com acentos', () => {
  const decomposed = 'ac\u0327a\u0303o,';                 // "ação," em forma decomposta
  assert.equal(displayText(decomposed), 'ação');
  assert.equal(displayText('autoconfiança.', 'upper'), 'AUTOCONFIANÇA');
  assert.equal(displayText('você?', 'upper'), 'VOCÊ?');
});

test('correções mantêm o tempo das palavras iguais (não "empurram" palavras para pausas cortadas)', () => {
  const words = [{ start: 26.78, end: 26.9, word: 'A' }, { start: 27.78, end: 28, word: 'gente' }, { start: 28.1, end: 28.3, word: 'trata' },
    { start: 28.3, end: 28.6, word: 'auto' }, { start: 28.6, end: 29.2, word: '-confiança' }];
  const { words: out } = applyCorrections(words, [{ at: 26.78, from: 'A gente trata auto-confiança', to: 'A gente trata autoconfiança' }]);
  assert.deepEqual(out.map((w) => [w.word, w.start, w.end]), [['A', 26.78, 26.9], ['gente', 27.78, 28], ['trata', 28.1, 28.3], ['autoconfiança', 28.3, 29.2]]);
  const ins = applyCorrections([{ start: 1, end: 1.2, word: 'que' }, { start: 1.3, end: 1.8, word: 'saída' }], [{ at: 1, from: 'que saída', to: 'que a saída' }]).words;
  assert.deepEqual(ins.map((w) => w.word), ['que', 'a', 'saída']);
  assert.equal(ins[0].start, 1);
  assert.ok(ins[1].start >= 1.3 && ins[2].end === 1.8);
});

test('mapWordsByOverlap: mantém palavra com início adiantado, dá duração a palavra de 0 s e preserva a ordem', () => {
  const segs = buildSegments([{ id: 'A', start: 5.57, end: 12.8 }]);
  const out = mapWordsByOverlap([
    { start: 5.14, end: 5.96, word: 'Ontem' },   // ponto médio fora do pedaço, mas sobreposição grande
    { start: 9.48, end: 9.48, word: 'vou' },     // duração zero no Whisper
    { start: 9.48, end: 9.96, word: 'estudar' },
    { start: 2, end: 3, word: 'cortada' }
  ], segs);
  assert.deepEqual(out.map((w) => w.word), ['Ontem', 'vou', 'estudar']);
  assert.equal(out[0].start, 0);
});

// ---------- Frases (beats) ----------

test('splitLines equilibra linhas e evita terminar a 1ª linha em palavra fraca', () => {
  const ws = ['aperta', 'o', 'botão', 'de', 'soneca'].map((t, i) => W(i, i + 0.5, t));
  const lines = splitLines(ws, { maxChars: 14 });
  assert.equal(lines.length, 2);
  assert.ok(!isWeak(lines[0].at(-1)), lines.map((l) => l.map((w) => w.text).join(' ')).join(' / '));
  assert.equal(splitLines([W(0, 1, 'curto')], { maxChars: 14 }).length, 1);
});

test('buildBeats: quebra em frase, pausa e trecho; não termina em palavra fraca; sem órfãs', () => {
  const ws = [
    W(0, 0.3, 'Toda'), W(0.3, 0.6, 'vez'), W(0.6, 0.8, 'que'), W(0.8, 1.1, 'você'), W(1.1, 1.5, 'aperta'), W(1.5, 1.6, 'o'), W(1.6, 2, 'botão'),
    W(2, 2.2, 'de'), W(2.2, 2.8, 'soneca.'),
    W(3.5, 3.9, 'Ontem', { group: 'K2' }), W(3.9, 4.2, 'à', { group: 'K2' }), W(4.2, 4.6, 'noite', { group: 'K2' }),
    W(4.7, 5.2, 'mais', { group: 'K2' })
  ];
  const beats = buildBeats(ws, { maxChars: 10, maxLines: 2 });
  const texts = beats.map((b) => b.words.map((w) => w.text).join(' '));
  for (const b of beats.slice(0, -1)) assert.ok(!isWeak(b.words.at(-1)), `termina em fraca: ${texts}`);
  assert.ok(texts.some((t) => t.endsWith('soneca.')), 'quebra no fim da frase');
  assert.ok(texts.every((t, i) => i === 0 || !t.startsWith('Ontem') || !texts[i - 1].includes('Ontem')));
  assert.ok(!texts.includes('mais'), 'palavra órfã unida ao bloco anterior');
  for (let i = 1; i < beats.length; i += 1) assert.ok(beats[i].start >= beats[i - 1].end - 1e-9, 'sem sobreposição');
  assert.ok(beats.every((b) => b.end - b.start >= 0.1));
});

// ---------- Modos, layout e movimento ----------

test('chooseMode: impacto com zoom, ênfase com palavra-chave, conversação no resto', () => {
  const b = { start: 10, end: 11.5, words: [W(10, 10.5, 'se'), W(10.5, 11.4, 'coleciona')] };
  assert.equal(chooseMode(b, { zooms: [{ start: 10.2, end: 11.5 }] }).mode, 'impacto');
  assert.deepEqual(chooseMode(b, { emphasis: ['Coleciona'] }), { mode: 'enfase', keywords: [1] });
  assert.equal(chooseMode(b, {}).mode, 'conversacao');
  const long = { start: 0, end: 3, words: 'um dois tres quatro cinco seis'.split(' ').map((t, i) => W(i * 0.5, i * 0.5 + 0.4, t)) };
  assert.equal(chooseMode(long, { zooms: [{ start: 0, end: 3 }] }).mode, 'conversacao', 'frase longa não vira impacto');
});

test('layout respeita as áreas seguras e reduz texto largo demais', () => {
  assert.equal(safeCenterX(), 490);
  const low = placeBlock({ y: 1900, lines: 2, size: 80 });
  assert.ok(low.y + 90 <= SAFE_AREA.bottom, 'não invade a faixa inferior');
  const high = placeBlock({ y: 0, lines: 2, size: 80 });
  assert.ok(high.y - 90 >= SAFE_AREA.top, 'não invade o topo');
  assert.ok(fitSize(['AUTOCONFIANÇA AUTOCONFIANÇA'], 104) < 104);
  assert.equal(fitSize(['curto'], 104), 104);
});

test('motion: tags de entrada/saída e palavra ativa só por cor', () => {
  const pop = blockMotion({ entry: 'pop', exit: 'fade', x: 490, y: 1300, durationMs: 1500 });
  assert.match(pop, /^\{\\an5\\pos\(490,1300\)\\fscx72\\fscy72\\t\(0,\d+,\\fscx108\\fscy108\)/);
  assert.match(pop, /\\fad\(\d+,120\)\}$/);
  assert.match(blockMotion({ entry: 'slide-up', exit: 'none', x: 490, y: 1300, durationMs: 900 }), /\\move\(490,1328,490,1300,0,140\).*\\fad\(\d+,0\)/);
  assert.match(blockMotion({ entry: 'zoom-in', exit: 'fade', x: 1, y: 2, dy: 6, durationMs: 300 }), /\\pos\(1,8\).*\\blur6/);
  assert.throws(() => blockMotion({ entry: 'giro', exit: 'fade', x: 0, y: 0, durationMs: 1 }));
  assert.equal(revealTag(5, 5), '{\\alpha&H00&}');
  assert.equal(revealTag(5.5, 5), '{\\alpha&HFF&\\t(500,590,\\alpha&H00&)}');
  const active = activeColorTag(5.2, 5.6, 5, { base: '&H00FFFFFF', active: '&H006ED3FF' });
  assert.equal(active, '{\\1c&H00FFFFFF\\t(200,240,\\1c&H006ED3FF)\\t(600,680,\\1c&H00FFFFFF)}');
  assert.ok(!/fsc/.test(active), 'sem escala na palavra ativa (evita tremor)');
});

// ---------- Presets ----------

test('presets incluídos são válidos e o validador aponta erros', () => {
  assert.ok(listPresets().includes('limpo') && listPresets().includes('contraste'));
  for (const name of listPresets()) assert.deepEqual(validatePreset(loadPreset(name)), [], name);
  const bad = validatePreset({ name: 'x', font: { family: 'F' }, colors: { text: 'branco' }, modes: { conversacao: { size: 999, y: 3000, entry: 'giro', exit: 'fade' } } });
  assert.ok(bad.some((e) => e.includes('colors.text')) && bad.some((e) => e.includes('size')) && bad.some((e) => e.includes('entry')) && bad.some((e) => e.includes('modes.impacto ausente')));
  assert.throws(() => loadPreset('../fora'), /inválido/);
  assert.throws(() => loadPreset('nao-existe'), /não encontrado/);
});

// ---------- Especificação e ASS ----------

function sample() {
  const plan = {
    plan_version: 'v9', output: { fps: 30 },
    edit: { keep: [{ id: 'K1', start: 0, end: 4 }, { id: 'K2', start: 5, end: 8 }] },
    transitions: { between_groups_seconds: 0.2 },
    captions: { enabled: false, emphasis_words: ['promessa'], corrections: [{ at: 5.5, from: 'sumar', to: 'somar' }] },
    zooms: [{ at: 6.4, until: 7.6, scale: 1.12 }]
  };
  const words = [
    { start: 0.2, end: 0.5, word: 'Toda' }, { start: 0.5, end: 0.8, word: 'vez' }, { start: 0.8, end: 1.3, word: 'promessa' },
    { start: 1.3, end: 1.8, word: 'quebrada.' }, { start: 4.3, end: 4.6, word: 'cortada' },
    { start: 5.2, end: 5.5, word: 'vai' }, { start: 5.5, end: 6, word: 'sumar.' }, { start: 6.5, end: 7, word: 'ela' }, { start: 7, end: 7.5, word: 'coleciona.' }
  ];
  return { plan, transcript: { segments: [{ words }] } };
}

test('buildCaptionSpec: reproduzível, com modos, correções e sem palavras cortadas', () => {
  const { plan, transcript } = sample();
  const preset = loadPreset('limpo');
  const now = new Date('2026-11-18T10:00:00Z');
  const a = buildCaptionSpec({ plan, transcript, preset, project: 'p', now });
  const b = buildCaptionSpec({ plan, transcript, preset, project: 'p', now });
  assert.deepEqual(a, b, 'mesma entrada → mesma saída');
  const text = a.beats.flatMap((x) => x.lines.flat().map((w) => w.text)).join(' ');
  assert.ok(text.includes('somar') && !text.includes('sumar') && !text.includes('cortada'));
  assert.deepEqual(new Set(a.beats.map((x) => x.mode)), new Set(['enfase', 'conversacao', 'impacto']));
  const impact = a.beats.find((x) => x.mode === 'impacto');
  assert.ok(impact.lines.flat().every((w) => w.text === w.text.toLocaleUpperCase('pt-BR')));
  assert.equal(a.plan, 'v9');
  assert.equal(a.preset, 'limpo');
  for (const beat of a.beats) {
    assert.ok(beat.y >= SAFE_AREA.top && beat.y <= SAFE_AREA.bottom);
    assert.equal(beat.x, 490);
  }
  assert.throws(() => buildCaptionSpec({ plan: { ...plan, captions: { ...plan.captions, corrections: [{ at: 1, from: 'inexistente', to: 'x' }] } }, transcript, preset, project: 'p' }), { code: 'CORRECTION_NOT_FOUND' });
});

test('specToAss: 2 camadas por beat, sem eventos por palavra, cores e escape', () => {
  const { plan, transcript } = sample();
  transcript.segments[0].words[0].word = 'Toda{\\b1}';
  const preset = loadPreset('limpo');
  const spec = buildCaptionSpec({ plan, transcript, preset, project: 'p' });
  const ass = specToAss(spec, preset);
  const events = ass.split('\n').filter((l) => l.startsWith('Dialogue'));
  assert.equal(events.length, spec.beats.length * 2, 'uma sombra + um texto por beat');
  assert.equal(events.filter((e) => e.startsWith('Dialogue: 0,')).length, spec.beats.length);
  assert.match(ass, /Style: Texto,Segoe UI Black,/);
  assert.match(ass, /WrapStyle: 2/);
  assert.ok(ass.includes('Toda(/b1)'), 'texto do usuário não vira comando ASS');
  assert.ok(ass.includes('\\1c&H0027B6FF}'), 'palavra-chave na cor de destaque');
  assert.ok(!/\\r[^a-z]/.test(ass), 'sem \\r (resetaria as animações do bloco)');
});

test('preset marca-teste: paleta do contexto, caixa vinho só no impacto, uma camada e sem destaque dentro da caixa', () => {
  const preset = loadPreset('marca-teste');
  assert.equal(preset.palette_source, 'context/proposals/palette-2026-11-18.json');
  assert.equal(preset.colors.text, '#F5F1E8');
  assert.equal(preset.modes.impacto.box.color, '#9D3434');
  const { plan, transcript } = sample();
  const spec = buildCaptionSpec({ plan, transcript, preset, project: 'p' });
  const ass = specToAss(spec, preset);
  assert.match(ass, /Style: Caixa,Segoe UI Black,64,&H00E8F1F5,&H00E8F1F5,&H0034349D,&H0034349D,.*,3,16,0,5/);
  const impactBeats = spec.beats.filter((b) => b.mode === 'impacto').length;
  const boxEvents = ass.split('\n').filter((l) => l.startsWith('Dialogue') && l.includes(',Caixa,'));
  assert.equal(boxEvents.length, impactBeats);
  assert.ok(boxEvents.every((e) => e.includes('\\bord16') && !e.includes('&H004AA3D7')), 'sem âmbar dentro da caixa');
  const total = ass.split('\n').filter((l) => l.startsWith('Dialogue')).length;
  assert.equal(total, (spec.beats.length - impactBeats) * 2 + impactBeats);
});

test('validação de caixa no preset', () => {
  const base = loadPreset('marca-teste');
  const badColor = structuredClone(base);
  badColor.modes.impacto.box.color = 'vinho';
  assert.ok(validatePreset(badColor).some((e) => e.includes('box.color')));
  const twoColors = structuredClone(base);
  twoColors.modes.enfase.box = { color: '#000000', padding: 10 };
  assert.ok(validatePreset(twoColors).some((e) => e.includes('única cor de caixa')));
});

// ---------- FFmpeg (argumentos) ----------

test('argumentos de prévia, folha de quadros e queima completa', () => {
  const p = buildPreviewArgs({ base: 'C:\\a b\\base & 1.mp4', assName: 'v2-limpo.v1.ass', start: 2, end: 9.5, output: 'C:\\o\\p.mp4' });
  assert.deepEqual(p.slice(p.indexOf('-ss'), p.indexOf('-ss') + 5), ['-ss', '2.000', '-t', '7.500', '-copyts']);
  assert.equal(p[p.indexOf('-vf') + 1], 'subtitles=filename=v2-limpo.v1.ass,setpts=PTS-STARTPTS');
  assert.ok(p.includes('-n'));
  const sheet = buildContactSheetArgs({ preview: 'p.mp4', output: 's.png', duration: 8 });
  assert.equal(sheet[sheet.indexOf('-vf') + 1], 'fps=2,scale=240:-1,tile=8x2:padding=4:color=0x202020');
  const burn = buildBurnArgs({ base: 'b.mp4', assName: 'x.ass', output: 'o.mp4' });
  assert.equal(burn[burn.indexOf('-c:a') + 1], 'copy');
  assert.deepEqual(parsePreviewRange('0-8'), { start: 0, end: 8 });
  assert.throws(() => parsePreviewRange('0-30'), /entre 1 e 10/);
  assert.throws(() => parsePreviewRange('x'), /--preview/);
  assert.equal(nextCaptionVersion(['v2-limpo.v1.json', 'v2-limpo.v3.json', 'v2-contraste.v7.json'], 'v2-limpo'), 'v4');
});

// ---------- Integração ----------

test('integração: prévia real com legendas sobre um render base sintético', async (t) => {
  let ffmpeg;
  try { ffmpeg = resolveTool('ffmpeg'); resolveTool('ffprobe'); } catch { t.skip('FFmpeg não encontrado'); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'creative-brain-cap-'));
  try {
    const proj = path.join(dir, 'reel & (4) é');
    fs.mkdirSync(path.join(proj, 'renders'), { recursive: true });
    fs.mkdirSync(path.join(proj, 'transcript'), { recursive: true });
    const base = path.join(proj, 'renders', 'base.mp4');
    execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=1080x1920:rate=30',
      '-f', 'lavfi', '-i', 'sine=frequency=300:sample_rate=48000', '-t', '6.8', '-c:v', 'libx264', '-preset', 'ultrafast',
      '-pix_fmt', 'yuv420p', '-c:a', 'aac', `file:${base}`], { windowsHide: true });
    const { plan, transcript } = sample();
    fs.writeFileSync(path.join(proj, 'transcript', 't.json'), JSON.stringify(transcript));
    fs.writeFileSync(path.join(proj, 'edit-plan.v9.json'), JSON.stringify({ ...plan, source: { transcript: 'transcript/t.json' }, renders: [{ version: 'v9', file: 'renders/base.mp4' }] }));
    const before = fs.readFileSync(base);
    const outs = [];
    const io = { env: process.env, out: (m) => outs.push(m), err: (m) => outs.push(`ERR ${m}`) };
    assert.equal(await captionsCli([proj, '--plan', 'edit-plan.v9.json', '--preset', 'limpo', '--preview', '0-5'], io), 0, outs.join('\n'));
    const prevDir = path.join(proj, 'captions', 'previews');
    const mp4 = fs.readdirSync(prevDir).find((f) => f.endsWith('.mp4'));
    const info = await probeVideo(path.join(prevDir, mp4));
    assert.ok(Math.abs(info.duration_seconds - 5) < 0.2, `duração ${info.duration_seconds}`);
    assert.ok(fs.readdirSync(prevDir).some((f) => f.endsWith('.png')), 'folha de quadros criada');
    assert.equal(await captionsCli([proj, '--plan', 'edit-plan.v9.json', '--preset', 'limpo', '--preview', '0-5'], io), 0);
    assert.ok(fs.existsSync(path.join(proj, 'captions', 'v9-limpo.v2.json')), 'segunda execução vira v2, sem sobrescrever');
    assert.deepEqual(fs.readFileSync(base), before, 'render base intacto');
    assert.equal(await captionsCli([proj, '--plan', 'edit-plan.v9.json', '--preset', 'limpo', '--full', '--preview', '0-5'], io), 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
