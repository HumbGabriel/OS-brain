// Testes de linha do tempo, legendas e render. Nunca usam vídeos pessoais:
// a integração gera um vídeo sintético numa pasta temporária (pulada se o FFmpeg não for encontrado).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  buildSegments, totalDuration, mapTime, applyCorrections, remapWords, normText,
  buildAss, chunkWords, assColor, assTime, escapeAss, displayWord,
  mapZooms, zoomExpression, buildFilterGraph, buildRenderArgs, renderProject, resolveTool, probeVideo
} from '../../src/video/index.js';

const W = (start, end, word, probability = 0.95) => ({ start, end, word, probability });

// ---------- Linha do tempo ----------

test('buildSegments calcula posições no vídeo final e recusa sobreposição', () => {
  const segs = buildSegments([{ id: 'B', start: 10, end: 12 }, { id: 'A', start: 0, end: 3 }]);
  assert.deepEqual(segs.map((s) => [s.id, s.output_start, s.duration]), [['A', 0, 3], ['B', 3, 2]]);
  assert.equal(totalDuration(segs), 5);
  assert.throws(() => buildSegments([{ start: 0, end: 5 }, { start: 4, end: 6 }]), /sobrepostos/);
  assert.throws(() => buildSegments([{ start: 3, end: 2 }]), /inválido/);
  assert.throws(() => buildSegments([]), /não tem trechos/);
});

test('mapTime converte tempos e devolve null para trechos cortados', () => {
  const segs = buildSegments([{ id: 'A', start: 0, end: 3 }, { id: 'B', start: 10, end: 12 }]);
  assert.equal(mapTime(1.5, segs), 1.5);
  assert.equal(mapTime(11, segs), 4);
  assert.equal(mapTime(5, segs), null);
});

test('applyCorrections troca palavras, mantém tempos e pontuação final', () => {
  const words = [W(10, 10.3, 'coloca'), W(10.3, 10.5, '10'), W(10.5, 10.9, 'pais', 0.37), W(10.9, 11, 'de'), W(20, 20.4, 'auto', 0.3), W(20.4, 21, '-confiança.'), W(30, 30.2, 'por'), W(30.2, 30.4, 'isso'), W(30.4, 30.5, 'que'), W(30.5, 31, 'saída')];
  const { words: out, applied, notFound } = applyCorrections(words, [
    { at: 10.5, from: 'coloca 10 pais', to: 'coloca 10 páginas' },
    { at: 20, from: 'auto-confiança', to: 'autoconfiança' },
    { at: 31.2, from: 'por isso que saída', to: 'por isso que a saída' },
    { at: 50, from: 'inexistente', to: 'x' },
    { at: 10, from: 'coloca', to: 'IGNORADA', approved: false }
  ]);
  assert.equal(applied.length, 3);
  assert.deepEqual(notFound.map((c) => c.from), ['inexistente']);
  const texts = out.map((w) => w.word);
  assert.ok(texts.includes('páginas') && !texts.includes('pais'));
  assert.ok(texts.includes('autoconfiança.'), 'pontuação final preservada');
  assert.deepEqual(texts.slice(-5), ['por', 'isso', 'que', 'a', 'saída']);
  const auto = out.find((w) => w.word === 'autoconfiança.');
  assert.deepEqual([auto.start, auto.end, auto.probability, auto.corrected], [20, 21, 0.3, true]);
  assert.ok(texts.includes('coloca'), 'correção não aprovada é ignorada');
});

test('remapWords descarta palavras cortadas e reposiciona as mantidas', () => {
  const segs = buildSegments([{ id: 'A', start: 0, end: 2 }, { id: 'B', start: 10, end: 12 }]);
  const out = remapWords([W(0.5, 1, 'um'), W(5, 6, 'cortada'), W(10.2, 10.8, 'dois')], segs);
  assert.deepEqual(out.map((w) => [w.word, w.start, w.end, w.segment]), [['um', 0.5, 1, 'A'], ['dois', 2.2, 2.8, 'B']]);
  assert.equal(normText('Autoconfiança!'), 'autoconfianca');
});

// ---------- Legendas ASS ----------

test('utilitários de ASS: cor, tempo, escape e exibição', () => {
  assert.equal(assColor('#FFD400'), '&H0000D4FF');
  assert.equal(assColor('ffffff'), '&H00FFFFFF');
  assert.throws(() => assColor('amarelo'));
  assert.equal(assTime(83.456), '0:01:23.46');
  assert.equal(escapeAss('a{\\b1}b\nc'), 'a(/b1)b c');
  assert.equal(displayWord('promessas,'), 'promessas');
  assert.equal(displayWord('hoje?'), 'hoje?');
});

test('chunkWords quebra por tamanho, pontuação, pausa e trecho', () => {
  const words = [W(0, 0.2, 'a'), W(0.2, 0.4, 'b'), W(0.4, 0.6, 'c'), W(0.6, 0.8, 'd.'), W(0.8, 1, 'e'), W(2, 2.2, 'f')]
    .map((w, i) => ({ ...w, segment: i < 5 ? 'K1' : 'K1' }));
  assert.deepEqual(chunkWords(words).map((c) => c.map((w) => w.word)), [['a', 'b', 'c'], ['d.'], ['e'], ['f']]);
  const crossing = [{ ...W(0, 0.2, 'x'), segment: 'K1' }, { ...W(0.2, 0.4, 'y'), segment: 'K2' }];
  assert.equal(chunkWords(crossing).length, 2);
});

test('buildAss gera estilos, destaque da palavra atual, ênfase e textos na tela', () => {
  const words = [W(0, 0.4, 'Toda'), W(0.4, 0.8, 'soneca,'), W(0.8, 1.2, 'você')].map((w) => ({ ...w, segment: 'K1' }));
  const ass = buildAss({
    words, emphasis: ['soneca'], duration: 10,
    style: { font: 'Arial Black (já instalada)', size_px: 78, highlight_color: '#FFD400' },
    overlays: [{ output_at: 0, until: 2.6, text: 'Soneca = promessa {quebrada}?' }, { output_at: 'fim-3.0', until: 'fim', text: 'Fim' }]
  });
  assert.match(ass, /PlayResX: 1080\nPlayResY: 1920/);
  assert.match(ass, /Style: Legenda,Arial Black,78,/);
  const dialogues = ass.split('\n').filter((l) => l.startsWith('Dialogue'));
  assert.equal(dialogues.length, 5);
  assert.ok(dialogues[0].includes('{\\c&H0000D4FF\\fscx112\\fscy112}Toda{\\r}'));
  assert.ok(dialogues[0].includes('{\\c&H0000D4FF}soneca{\\r}'), 'ênfase sem vírgula');
  assert.ok(ass.includes('Dialogue: 2,0:00:00.00,0:00:02.60,Tela,,0,0,0,,Soneca = promessa (quebrada)?'));
  assert.ok(ass.includes('Dialogue: 2,0:00:07.00,0:00:10.00,Tela,,0,0,0,,Fim'));
});

// ---------- Comando do FFmpeg ----------

test('zooms: mapeados para o vídeo final e expressão sem vírgulas soltas', () => {
  const segs = buildSegments([{ id: 'A', start: 0, end: 3 }, { id: 'B', start: 10, end: 12 }]);
  const zooms = mapZooms([{ at: 1, until: 2, scale: 1.12 }, { at: 5, until: 6, scale: 1.2 }, { at: 10.5, until: 11.5, scale: 1.1, type: 'suave' }], segs);
  assert.deepEqual(zooms.map((z) => [z.start, z.end]), [[1, 2], [3.5, 4.5]]);
  const expr = zoomExpression(zooms);
  assert.equal(expr, 'if(between(it,1.000,2.000),1.120,if(between(it,3.500,4.500),1+0.100*min(1,(it-3.500)/0.35),1))');
  const graph = buildFilterGraph(segs, zooms, { audio: { highpass_hz: 80, denoise: 'leve', loudness: { integrated_lufs: -14, true_peak_db: -1.5 } } });
  assert.ok(graph.includes("[0:v]trim=start=0.000:end=3.000,setpts=PTS-STARTPTS[v0]"));
  assert.ok(graph.includes('[v0][a0][v1][a1]concat=n=2:v=1:a=1[vc][ac]'));
  assert.ok(graph.includes(`zoompan=z='${expr}'`));
  assert.ok(graph.includes('subtitles=filename=captions.ass'));
  assert.ok(graph.includes('highpass=f=80,afftdn=nf=-25,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000'));
  assert.ok(!buildFilterGraph(segs, [], {}).includes('zoompan'), 'sem zooms não usa zoompan');
});

test('argumentos do render: nunca sobrescreve e usa file: com caminho absoluto', () => {
  const args = buildRenderArgs({ input: 'C:\\a b\\in & 1.mp4', output: 'C:\\a b\\out.mp4', filterGraph: 'G' });
  assert.equal(args[4], '-n');
  assert.equal(args[args.indexOf('-i') + 1], `file:${path.resolve('C:\\a b\\in & 1.mp4')}`);
  assert.equal(args.at(-1), `file:${path.resolve('C:\\a b\\out.mp4')}`);
  assert.equal(args[args.indexOf('-filter_complex') + 1], 'G');
});

// ---------- Projeto sintético ----------

function makeProject(dir, { withVideo = false, ffmpeg } = {}) {
  const proj = path.join(dir, "projeto teste & (1)");
  fs.mkdirSync(path.join(proj, 'work'), { recursive: true });
  fs.mkdirSync(path.join(proj, 'transcript'), { recursive: true });
  const video = path.join(proj, 'work', 'trabalho.mp4');
  if (withVideo) {
    execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=1080x1920:rate=30',
      '-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=48000', '-t', '6', '-c:v', 'libx264', '-preset', 'ultrafast',
      '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', `file:${video}`], { windowsHide: true });
  } else {
    fs.writeFileSync(video, 'x');
  }
  const words = [W(0.2, 0.6, 'Toda'), W(0.6, 1.0, 'vez'), W(1.0, 1.6, 'soneca.'), W(2.5, 3.0, 'cortado'), W(4.0, 4.4, 'vai'), W(4.4, 5.0, 'sumar')];
  fs.writeFileSync(path.join(proj, 'transcript', 'transcript.json'), JSON.stringify({ audio_duration_seconds: 6, segments: [{ words }] }));
  const plan = {
    project: 'sintetico', plan_version: 'v1',
    source: { working_copy: 'work/trabalho.mp4', transcript: 'transcript/transcript.json' },
    output: { width: 1080, height: 1920, fps: 30 },
    edit: { keep: [{ id: 'K1', start: 0, end: 2 }, { id: 'K2', start: 3.8, end: 5.5 }] },
    captions: { style: { font: 'Arial Black', size_px: 78 }, emphasis_words: ['soneca'], corrections: [{ at: 4.4, from: 'sumar', to: 'somar' }] },
    zooms: [{ at: 0.5, until: 1.5, scale: 1.12 }],
    on_screen_text: [{ output_at: 0, until: 1.5, text: 'Teste' }],
    audio: { highpass_hz: 80, denoise: 'leve', loudness: { integrated_lufs: -14, true_peak_db: -1.5 } }
  };
  fs.writeFileSync(path.join(proj, 'edit-plan.v1.json'), JSON.stringify(plan));
  return proj;
}

test('renderProject em simulação não grava nada e valida correções', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'creative-brain-render-'));
  try {
    const proj = makeProject(dir);
    const before = fs.readdirSync(proj).sort();
    const job = await renderProject(proj, { dryRun: true });
    assert.equal(job.executed, false);
    assert.equal(job.duration, 3.7);
    assert.equal(job.corrections.applied, 1);
    assert.ok(job.ass.includes('somar') && !job.ass.includes('cortado'));
    assert.deepEqual(fs.readdirSync(proj).sort(), before);

    const plan = JSON.parse(fs.readFileSync(path.join(proj, 'edit-plan.v1.json'), 'utf8'));
    plan.captions.corrections.push({ at: 1, from: 'palavra que não existe', to: 'x' });
    fs.writeFileSync(path.join(proj, 'edit-plan.v2.json'), JSON.stringify(plan));
    await assert.rejects(renderProject(proj, { planFile: 'edit-plan.v2.json', dryRun: true }), { code: 'CORRECTION_NOT_FOUND' });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('integração: render real de um vídeo sintético (cortes, zoom, legendas, áudio)', async (t) => {
  let ffmpeg;
  try { ffmpeg = resolveTool('ffmpeg'); resolveTool('ffprobe'); } catch { t.skip('FFmpeg não encontrado (defina FFMPEG_PATH ou abra um terminal com o PATH atualizado)'); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'creative-brain-render-'));
  try {
    const proj = makeProject(dir, { withVideo: true, ffmpeg });
    const sourceBefore = fs.readFileSync(path.join(proj, 'work', 'trabalho.mp4'));
    const job = await renderProject(proj);
    assert.equal(job.executed, true);
    const info = await probeVideo(job.output);
    assert.equal(info.video.width, 1080);
    assert.equal(info.video.height, 1920);
    assert.equal(info.video.fps, 30);
    assert.equal(info.audio.present, true);
    assert.ok(Math.abs(info.duration_seconds - 3.7) < 0.15, `duração ${info.duration_seconds}`);
    assert.ok(fs.readFileSync(job.captionsPath, 'utf8').includes('somar'));
    assert.deepEqual(fs.readFileSync(path.join(proj, 'work', 'trabalho.mp4')), sourceBefore, 'cópia de trabalho intacta');
    await assert.rejects(renderProject(proj), { code: 'OUTPUT_EXISTS' }, 'não sobrescreve');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
