// Corte de pausas, transições suaves, silêncios e render sem legendas. Sem vídeos pessoais.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  splitByPauses, buildSegments, totalDuration, mapTime, snapToFrame, transitionDurations,
  buildFilterGraph, mapZooms, parseSilenceLog, buildSilenceArgs, detectSilences, prepareRender, renderProject, resolveTool, probeVideo
} from '../../src/video/index.js';

test('splitByPauses corta pausas internas com margens e encurta bordas', () => {
  const keeps = [{ id: 'K1', start: 0, end: 10, label: 'A' }];
  const silences = [
    { start: 0, end: 0.5 },     // borda inicial
    { start: 3, end: 3.2 },     // curta demais (< 0,35 s): fica
    { start: 5, end: 6 },       // interna: corta
    { start: 9.6, end: 12 }     // borda final
  ];
  const out = splitByPauses(keeps, silences, { minPause: 0.35, marginBefore: 0.06, marginAfter: 0.09 });
  assert.deepEqual(out.map((p) => [p.id, p.group, p.start, p.end]), [['K1.1', 'K1', 0.41, 5.06], ['K1.2', 'K1', 5.91, 9.66]]);
  assert.equal(out[0].label, 'A');
});

test('splitByPauses descarta sobras curtas na borda e não corta no meio se sobrar pedaço minúsculo', () => {
  const edge = splitByPauses([{ id: 'K2', start: 5.14, end: 17.86 }], [{ start: 5.23, end: 5.66 }]);
  assert.deepEqual(edge.map((p) => [p.id, p.start]), [['K2', 5.57]], 'sobra de 0,15 s antes da pausa foi descartada');

  const middle = splitByPauses([{ id: 'K3', start: 0, end: 10 }], [{ start: 4, end: 4.5 }, { start: 4.6, end: 5.2 }], { minPiece: 0.3 });
  assert.equal(middle.length, 2, 'o pedaço minúsculo entre as duas pausas foi unido ao vizinho');
  const covered = middle.reduce((s, p) => s + (p.end - p.start), 0);
  assert.ok(covered > 9, 'nenhum trecho com fala foi perdido');
});

test('buildSegments com transições: sobreposição, quadros exatos e validação', () => {
  const pieces = [{ id: 'K1', start: 0.31, end: 5.13 }, { id: 'K2.1', group: 'K2', start: 5.57, end: 12.8 }, { id: 'K2.2', group: 'K2', start: 13.2, end: 16.2 }];
  const t = { within_group_seconds: 0.1, between_groups_seconds: 0.2 };
  assert.deepEqual(transitionDurations(pieces, t), [0, 0.2, 0.1]);
  const segs = buildSegments(pieces, { transitions: t, fps: 30 });
  assert.equal(segs[0].start, snapToFrame(0.31));
  assert.equal(snapToFrame(0.31), 0.3);
  assert.equal(segs[1].output_start, Math.round((segs[0].duration - 0.2) * 1000) / 1000);
  assert.equal(totalDuration(segs), Math.round((segs.reduce((s, x) => s + x.duration, 0) - 0.3) * 1000) / 1000);
  assert.throws(() => buildSegments([{ id: 'A', start: 0, end: 0.15 }, { id: 'B', start: 1, end: 3 }], { transitions: { between_groups_seconds: 0.2 } }), /curto demais/);
});

test('mapTime com clamp leva bordas de zoom para o trecho mantido mais próximo', () => {
  const segs = buildSegments([{ id: 'A', start: 0, end: 2 }, { id: 'B', start: 3, end: 5 }]);
  assert.equal(mapTime(2.5, segs), null);
  assert.equal(mapTime(2.5, segs, 'start'), 2);
  assert.equal(mapTime(2.5, segs, 'end'), 2);
  const zooms = mapZooms([{ at: 1.5, until: 2.5, scale: 1.1 }, { at: 2.4, until: 4, scale: 1.1 }], segs);
  assert.deepEqual(zooms.map((z) => [z.start, z.end]), [[1.5, 2], [2, 3]]);
});

test('filtergraph com transições usa xfade/acrossfade com offsets corretos e corte seco quando 0', () => {
  const segs = buildSegments([{ id: 'A', start: 0, end: 3 }, { id: 'B', start: 4, end: 6 }, { id: 'C', start: 7, end: 9 }],
    { transitions: { between_groups_seconds: 0.2 } });
  const g = buildFilterGraph(segs, [], { captionsFile: null });
  assert.ok(g.includes('[v0][v1]xfade=transition=fade:duration=0.200:offset=2.800[vx1]'));
  assert.ok(g.includes('[a0][a1]acrossfade=d=0.200:c1=tri:c2=tri[ax1]'));
  assert.ok(g.includes('[vx1][v2]xfade=transition=fade:duration=0.200:offset=4.600[vc]'));
  assert.ok(!g.includes('afade'), 'sem fades duplicados quando há acrossfade');
  assert.ok(!g.includes('subtitles'), 'legendas desligadas');

  const mixed = buildSegments([{ id: 'A', start: 0, end: 3 }, { id: 'A2', group: 'A', start: 4, end: 6 }, { id: 'B', start: 7, end: 9 }],
    { transitions: { within_group_seconds: 0, between_groups_seconds: 0.2 } });
  const gm = buildFilterGraph(mixed, [], { captionsFile: null });
  assert.ok(gm.includes('[v0][a0][v1][a1]concat=n=2:v=1:a=1[vx1][ax1]'));
  assert.ok(gm.includes('xfade=transition=fade:duration=0.200:offset=4.800[vc]'));
});

test('parseSilenceLog lê o log do silencedetect e fecha silêncio aberto no fim', () => {
  const log = '[silencedetect @ 0x1] silence_start: -0.002\n[silencedetect] silence_end: 0.4 | silence_duration: 0.402\n silence_start: 5.23\n silence_end: 5.66 | x\n silence_start: 170.9';
  assert.deepEqual(parseSilenceLog(log, 172), [{ start: 0, end: 0.4, duration: 0.4 }, { start: 5.23, end: 5.66, duration: 0.43 }, { start: 170.9, end: 172, duration: 1.1 }]);
  const args = buildSilenceArgs('C:\\a b\\v & 1.mp4', { noiseDb: -40, minDuration: 0.3 });
  assert.ok(args.includes('silencedetect=noise=-40dB:d=0.3'));
  assert.ok(args.find((a) => a.startsWith('file:')).endsWith('v & 1.mp4'));
});

test('prepareRender com legendas desligadas e sem textos não gera .ass', () => {
  const plan = {
    project: 'p', plan_version: 'v2', source: { working_copy: 'w.mp4' }, output: { fps: 30 },
    edit: { keep: [{ id: 'K1', start: 0, end: 2 }, { id: 'K2', start: 3, end: 5 }] },
    transitions: { between_groups_seconds: 0.2 }, captions: { enabled: false }, on_screen_text: [], zooms: [], audio: {}
  };
  const job = prepareRender('C:/proj', plan, { segments: [{ words: [{ start: 0.5, end: 1, word: 'x' }] }] });
  assert.equal(job.ass, null);
  assert.equal(job.captionsPath, null);
  assert.equal(job.captions_enabled, false);
  assert.equal(job.duration, 3.8);
  assert.ok(!job.filterGraph.includes('subtitles'));
});

test('integração: silêncios reais e render com transições suaves num vídeo sintético', async (t) => {
  let ffmpeg;
  try { ffmpeg = resolveTool('ffmpeg'); resolveTool('ffprobe'); } catch { t.skip('FFmpeg não encontrado'); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'creative-brain-trans-'));
  try {
    const proj = path.join(dir, 'proj (2) & teste');
    fs.mkdirSync(path.join(proj, 'work'), { recursive: true });
    fs.mkdirSync(path.join(proj, 'transcript'), { recursive: true });
    const video = path.join(proj, 'work', 'w.mp4');
    // 1 s de tom, 1 s de silêncio, 2 s de tom
    execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=1080x1920:rate=30',
      '-f', 'lavfi', '-i', "aevalsrc='if(between(t,1,2),0,0.5*sin(2*PI*440*t))':s=48000:d=4", '-t', '4',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', `file:${video}`], { windowsHide: true });
    const silences = await detectSilences(video, { ffmpeg, noiseDb: -38, minDuration: 0.25, totalDuration: 4 });
    assert.ok(silences.some((s) => Math.abs(s.start - 1) < 0.1 && Math.abs(s.end - 2) < 0.1), JSON.stringify(silences));

    const pieces = splitByPauses([{ id: 'K1', start: 0, end: 4 }], silences);
    assert.equal(pieces.length, 2);
    fs.writeFileSync(path.join(proj, 'transcript', 't.json'), JSON.stringify({ segments: [] }));
    fs.writeFileSync(path.join(proj, 'edit-plan.v2.json'), JSON.stringify({
      project: 'sint', plan_version: 'v2', source: { working_copy: 'work/w.mp4', transcript: 'transcript/t.json' },
      output: { width: 1080, height: 1920, fps: 30 }, edit: { keep: pieces },
      transitions: { within_group_seconds: 0.1, between_groups_seconds: 0.2 }, captions: { enabled: false }, on_screen_text: [],
      zooms: [{ at: 0.2, until: 0.8, scale: 1.12 }], audio: { highpass_hz: 80 }
    }));
    const job = await renderProject(proj, { planFile: 'edit-plan.v2.json' });
    const info = await probeVideo(job.output);
    assert.ok(Math.abs(info.duration_seconds - job.duration) < 0.1, `${info.duration_seconds} vs ${job.duration}`);
    assert.equal(info.audio.present, true);
    assert.equal(job.captionsPath, null);
    assert.deepEqual(fs.readdirSync(job.rendersDir), ['sint-v2.mp4'], 'nenhum .ass criado');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
