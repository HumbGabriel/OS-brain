// Testes do VIDEO EDITOR AI (inspeção). Nunca usam vídeos pessoais:
// - unidades: saídas simuladas do FFprobe e execFile falso;
// - integração: vídeos sintéticos gerados pelo FFmpeg numa pasta temporária (pulada se o FFmpeg não for encontrado).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  summarizeProbe, buildProbeArgs, parseRate, checkInputFile, probeVideo,
  resolveTool, runTool, findOnPath, VideoToolError, formatProbeReport, formatDuration, formatBytes, formatBitRate
} from '../../src/video/index.js';
import { main as probeCli } from '../../src/video/video-probe-cli.js';

const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'creative-brain-video-'));

// ---------- Saídas simuladas do FFprobe ----------

const phoneVertical = {
  streams: [
    { codec_type: 'video', codec_name: 'h264', profile: 'High', width: 1080, height: 1920, sample_aspect_ratio: '1:1', avg_frame_rate: '30/1', r_frame_rate: '30/1', bit_rate: '12000000', pix_fmt: 'yuv420p' },
    { codec_type: 'audio', codec_name: 'aac', channels: 2, sample_rate: '48000', bit_rate: '192000' }
  ],
  format: { format_long_name: 'QuickTime / MOV', duration: '61.533', size: '93000000', bit_rate: '12200000' }
};

const iphoneRotatedHdr = {
  streams: [
    {
      codec_type: 'video', codec_name: 'hevc', width: 1920, height: 1080, avg_frame_rate: '29321/1000', r_frame_rate: '30/1',
      color_transfer: 'arib-std-b67', side_data_list: [{ side_data_type: 'Display Matrix', rotation: -90 }]
    },
    { codec_type: 'audio', codec_name: 'aac', channels: 1, sample_rate: '44100' }
  ],
  format: { duration: '15.0' }
};

const horizontalNoAudio = {
  streams: [{ codec_type: 'video', codec_name: 'h264', width: 1920, height: 1080, avg_frame_rate: '30000/1001', r_frame_rate: '30000/1001' }],
  format: { duration: '3725.5', bit_rate: '8000000' }
};

const variants = (w, h, extra = {}) => ({
  streams: [{ codec_type: 'video', codec_name: 'h264', width: w, height: h, avg_frame_rate: '30/1', ...extra }],
  format: { duration: '10' }
});

test('parseRate interpreta frações do FFprobe', () => {
  assert.equal(parseRate('30/1'), 30);
  assert.ok(Math.abs(parseRate('30000/1001') - 29.97) < 0.01);
  assert.equal(parseRate('0/0'), null);
  assert.equal(parseRate('25'), 25);
  assert.equal(parseRate(undefined), null);
  assert.equal(parseRate('abc'), null);
});

test('vídeo vertical 1080×1920 de celular: já está pronto para 9:16', () => {
  // Caminho no formato do sistema atual (é o que probeVideo recebe de path.resolve).
  const info = summarizeProbe(phoneVertical, { filePath: path.join('x', 'meu video.mp4'), fileSizeBytes: 93_000_000 });
  assert.equal(info.duration_seconds, 61.533);
  assert.equal(info.video.width, 1080);
  assert.equal(info.video.height, 1920);
  assert.equal(info.video.aspect_ratio, '9:16');
  assert.equal(info.video.orientation, 'vertical');
  assert.equal(info.video.fps, 30);
  assert.equal(info.video.codec, 'h264');
  assert.equal(info.video.bit_rate, 12_000_000);
  assert.deepEqual(info.audio, { present: true, codec: 'aac', channels: 2, sample_rate: 48000, bit_rate: 192000 });
  assert.equal(info.overall_bit_rate, 12_200_000);
  assert.equal(info.file.size_bytes, 93_000_000);
  assert.equal(info.file.name, 'meu video.mp4');
  assert.equal(info.vertical_9_16.is_9_16, true);
  assert.equal(info.vertical_9_16.adaptation.code, 'OK');
  assert.equal(info.vertical_9_16.adaptation.needed, false);
});

test('iPhone com rotação, HDR e FPS variável: dimensões exibidas e avisos corretos', () => {
  const info = summarizeProbe(iphoneRotatedHdr);
  assert.equal(info.video.rotation, 270);
  assert.equal(info.video.width, 1080);
  assert.equal(info.video.height, 1920);
  assert.equal(info.video.orientation, 'vertical');
  assert.equal(info.vertical_9_16.adaptation.code, 'OK');
  assert.equal(info.video.hdr, true);
  assert.equal(info.video.variable_frame_rate, true);
  const notes = info.notes.join('\n');
  assert.match(notes, /HDR/);
  assert.match(notes, /variável/);
  assert.match(notes, /rotação de 270°/);
});

test('vídeo horizontal sem áudio: precisa de reenquadramento', () => {
  const info = summarizeProbe(horizontalNoAudio);
  assert.equal(info.video.orientation, 'horizontal');
  assert.equal(info.video.aspect_ratio, '16:9');
  assert.equal(info.audio.present, false);
  assert.equal(info.vertical_9_16.adaptation.code, 'REFRAME_HORIZONTAL');
  assert.ok(Math.abs(info.video.fps - 29.97) < 0.01);
  assert.match(info.notes.join('\n'), /Sem faixa de áudio/);
});

test('classifica outras proporções e resoluções', () => {
  assert.equal(summarizeProbe(variants(720, 1280)).vertical_9_16.adaptation.code, 'UPSCALE');
  const fourFive = summarizeProbe(variants(1080, 1350));
  assert.equal(fourFive.video.aspect_ratio, '4:5');
  assert.equal(fourFive.vertical_9_16.adaptation.code, 'ADJUST_VERTICAL');
  assert.equal(summarizeProbe(variants(1080, 1080)).vertical_9_16.adaptation.code, 'REFRAME_SQUARE');
  // 9:16 com arredondamento de codificador (1080×1918) ainda conta como 9:16
  assert.equal(summarizeProbe(variants(1080, 1918)).vertical_9_16.is_9_16, true);
  assert.equal(summarizeProbe(variants(2160, 3840)).vertical_9_16.adaptation.code, 'OK');
  // pixel anamórfico (SAR 4:3): 1440×1080 codificado é exibido como 1920×1080
  const anamorphic = summarizeProbe(variants(1440, 1080, { sample_aspect_ratio: '4:3' }));
  assert.equal(anamorphic.video.width, 1920);
  assert.equal(anamorphic.video.aspect_ratio, '16:9');
});

test('recusa arquivo sem vídeo (ex.: só áudio ou só capa)', () => {
  const audioOnly = { streams: [{ codec_type: 'audio', codec_name: 'mp3' }], format: {} };
  assert.throws(() => summarizeProbe(audioOnly), { code: 'NO_VIDEO_STREAM' });
  const coverOnly = { streams: [{ codec_type: 'video', codec_name: 'mjpeg', width: 600, height: 600, disposition: { attached_pic: 1 } }], format: {} };
  assert.throws(() => summarizeProbe(coverOnly), { code: 'NO_VIDEO_STREAM' });
  assert.throws(() => summarizeProbe({ streams: [{ codec_type: 'video' }] }), { code: 'NO_DIMENSIONS' });
});

test('relatório em português com todos os campos', () => {
  const text = formatProbeReport(summarizeProbe(phoneVertical, { filePath: 'C:\\v\\clip.mp4', fileSizeBytes: 93_000_000 }));
  for (const expected of ['Duração:        1:01.53', 'Resolução:      1080×1920', 'Proporção:      9:16', 'Orientação:     vertical',
    'FPS:            30', 'Codec:          h264 (High)', 'Taxa de bits:   12,00 Mb/s', 'aac · 2 canal(is) · 48000 Hz', '88,7 MB',
    '✔ Já está em 9:16.', 'Somente leitura']) {
    assert.ok(text.includes(expected), `faltou: ${expected}\n${text}`);
  }
  const horiz = formatProbeReport(summarizeProbe(horizontalNoAudio));
  assert.ok(horiz.includes('Sem faixa de áudio.') && horiz.includes('✖ Não está em 9:16.') && horiz.includes('1:02:05.50'));
  assert.equal(formatDuration(null), 'não informada');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBitRate(128000), '128 kb/s');
});

// ---------- Execução segura ----------

test('argumentos do FFprobe: caminho absoluto com prefixo file:, sem aspas nem escapes', () => {
  const weird = path.join(os.tmpdir(), 'Pasta com espaço', "-vídeo & 'teste' (1) %PATH% ^#!.mp4");
  const args = buildProbeArgs(weird);
  assert.equal(args.at(-1), `file:${path.resolve(weird)}`);
  assert.ok(!args.some((a) => a.includes('"')));
  assert.deepEqual(args.slice(0, -1), ['-v', 'error', '-hide_banner', '-print_format', 'json', '-show_format', '-show_streams']);
  // um nome começando com "-" não vira opção, e "concat:"/"http:" não viram protocolo
  assert.ok(buildProbeArgs('-i').at(-1).startsWith('file:'));
  assert.ok(buildProbeArgs('concat:a.mp4|b.mp4').at(-1).startsWith('file:'));
});

test('runTool executa sem shell e repassa os argumentos intactos', async () => {
  let captured;
  const fakeExecFile = (file, args, options, cb) => { captured = { file, args, options }; cb(null, '{"ok":true}', ''); };
  const args = ['-v', 'error', 'file:C:\\a b\\c & d.mp4'];
  const { stdout } = await runTool('C:\\tools\\ffprobe.exe', args, { execFileImpl: fakeExecFile, timeoutMs: 5000 });
  assert.equal(stdout, '{"ok":true}');
  assert.equal(captured.options.shell, false);
  assert.equal(captured.options.windowsHide, true);
  assert.equal(captured.options.timeout, 5000);
  assert.deepEqual(captured.args, args);
  await assert.rejects(runTool('x', 'texto', { execFileImpl: fakeExecFile }), { code: 'INVALID_ARGS' });
});

test('runTool traduz falhas em erros claros', async () => {
  const fail = (error, stderr = '') => (f, a, o, cb) => cb(Object.assign(new Error('falha'), error), '', stderr);
  await assert.rejects(runTool('ffprobe', [], { execFileImpl: fail({ code: 'ENOENT' }) }), { code: 'TOOL_NOT_FOUND' });
  await assert.rejects(runTool('ffprobe', [], { execFileImpl: fail({ killed: true, signal: 'SIGTERM' }) }), { code: 'TOOL_TIMEOUT' });
  await assert.rejects(
    runTool('ffprobe', [], { execFileImpl: fail({ code: 1 }, 'linha 1\nInvalid data found when processing input') }),
    (e) => e.code === 'TOOL_FAILED' && /Invalid data found/.test(e.message)
  );
});

// ---------- Localização das ferramentas ----------

test('resolveTool: variável de ambiente, pasta do FFMPEG_PATH e PATH', () => {
  const dir = tmpDir();
  try {
    const binDir = path.join(dir, 'ff bin (teste)');
    fs.mkdirSync(binDir);
    const ffmpeg = path.join(binDir, 'ffmpeg.exe');
    const ffprobe = path.join(binDir, 'ffprobe.exe');
    fs.writeFileSync(ffmpeg, '');
    fs.writeFileSync(ffprobe, '');
    const opts = (env) => ({ env, platform: 'win32' });

    assert.equal(resolveTool('ffprobe', opts({ FFPROBE_PATH: ffprobe })), ffprobe);
    assert.equal(resolveTool('ffprobe', opts({ FFPROBE_PATH: `"${ffprobe}"` })), ffprobe);
    assert.equal(resolveTool('ffprobe', opts({ FFMPEG_PATH: ffmpeg })), ffprobe);
    assert.equal(resolveTool('ffmpeg', opts({ PATH: ['C:\\nao\\existe', binDir].join(path.delimiter) })), ffmpeg);
    assert.equal(findOnPath('ffprobe', opts({ PATH: binDir })), ffprobe);
    assert.throws(() => resolveTool('ffprobe', opts({ FFPROBE_PATH: path.join(dir, 'nada.exe') })), (e) => e.code === 'TOOL_NOT_FOUND' && /FFPROBE_PATH/.test(e.message));
    assert.throws(() => resolveTool('ffprobe', opts({ PATH: dir })), (e) => e.code === 'TOOL_NOT_FOUND' && /novo terminal/.test(e.message));
    assert.throws(() => resolveTool('outra', opts({})), { code: 'UNKNOWN_TOOL' });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('ignora .cmd/.bat no Windows (exigiriam shell)', () => {
  const dir = tmpDir();
  try {
    fs.writeFileSync(path.join(dir, 'ffprobe.cmd'), '');
    assert.equal(findOnPath('ffprobe', { env: { PATH: dir, PATHEXT: '.CMD;.EXE' }, platform: 'win32' }), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---------- Validação do arquivo e fluxo com FFprobe simulado ----------

test('checkInputFile recusa ausente, pasta e vazio', () => {
  const dir = tmpDir();
  try {
    assert.throws(() => checkInputFile(''), { code: 'FILE_MISSING' });
    assert.throws(() => checkInputFile(path.join(dir, 'nao-existe.mp4')), { code: 'FILE_NOT_FOUND' });
    assert.throws(() => checkInputFile(dir), { code: 'NOT_A_FILE' });
    const empty = path.join(dir, 'vazio.mp4');
    fs.writeFileSync(empty, '');
    assert.throws(() => checkInputFile(empty), { code: 'EMPTY_FILE' });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('probeVideo com FFprobe simulado: caminho com caracteres especiais e arquivo intacto', async () => {
  const dir = tmpDir();
  try {
    const file = path.join(dir, "Meu vídeo & 'teste' (1) #2.mp4");
    fs.writeFileSync(file, 'conteúdo fictício');
    const before = fs.readFileSync(file);
    let call;
    const run = async (exe, args) => { call = { exe, args }; return { stdout: JSON.stringify(phoneVertical), stderr: '' }; };
    const info = await probeVideo(`"${file}"`, { ffprobePath: 'C:\\ff\\ffprobe.exe', run });
    assert.equal(call.exe, 'C:\\ff\\ffprobe.exe');
    assert.equal(call.args.at(-1), `file:${file}`);
    assert.equal(info.file.name, "Meu vídeo & 'teste' (1) #2.mp4");
    assert.equal(info.file.size_bytes, before.length);
    assert.deepEqual(fs.readFileSync(file), before);

    const badJson = async () => ({ stdout: 'não é json', stderr: '' });
    await assert.rejects(probeVideo(file, { ffprobePath: 'x', run: badJson }), { code: 'PROBE_INVALID_OUTPUT' });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI: argumentos inválidos e arquivo inexistente', async () => {
  const errs = [];
  const io = { env: {}, out: () => {}, err: (m) => errs.push(m) };
  assert.equal(await probeCli([], io), 2);
  assert.equal(await probeCli(['a.mp4', 'b.mp4'], io), 2);
  assert.equal(await probeCli(['a.mp4', '--outro'], io), 2);
  assert.equal(await probeCli([path.join(os.tmpdir(), 'nao-existe-123.mp4')], io), 2);
  assert.match(errs.join('\n'), /FILE_NOT_FOUND/);
});

// ---------- Integração com FFmpeg real e vídeos SINTÉTICOS (pulada se não houver FFmpeg) ----------

function realTools() {
  try {
    return { ffmpeg: resolveTool('ffmpeg'), ffprobe: resolveTool('ffprobe') };
  } catch {
    return null;
  }
}

test('integração: FFprobe real em vídeos sintéticos com nomes difíceis', async (t) => {
  const tools = realTools();
  if (!tools) { t.skip('FFmpeg/FFprobe não encontrados (defina FFMPEG_PATH ou abra um terminal com o PATH atualizado)'); return; }
  const dir = tmpDir();
  try {
    const vertical = path.join(dir, "Reel teste & 'aspas' (1) #2 é.mp4");
    const horizontal = path.join(dir, '-horizontal sem áudio.mp4');
    const gen = (args) => execFileSync(tools.ffmpeg, ['-hide_banner', '-loglevel', 'error', ...args], { windowsHide: true });
    gen(['-f', 'lavfi', '-i', 'testsrc2=size=1080x1920:rate=30', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000',
      '-t', '2', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', `file:${vertical}`]);
    gen(['-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=25', '-t', '1', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', `file:${horizontal}`]);

    const hash = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
    const before = [hash(vertical), hash(horizontal)];

    const v = await probeVideo(vertical, { ffprobePath: tools.ffprobe });
    assert.equal(v.video.width, 1080);
    assert.equal(v.video.height, 1920);
    assert.equal(v.video.fps, 30);
    assert.equal(v.video.codec, 'h264');
    assert.equal(v.audio.present, true);
    assert.equal(v.audio.codec, 'aac');
    assert.ok(Math.abs(v.duration_seconds - 2) < 0.2);
    assert.equal(v.vertical_9_16.adaptation.code, 'OK');

    const h = await probeVideo(horizontal, { ffprobePath: tools.ffprobe });
    assert.equal(h.video.orientation, 'horizontal');
    assert.equal(h.audio.present, false);
    assert.equal(h.vertical_9_16.adaptation.code, 'REFRAME_HORIZONTAL');

    // CLI completo, em texto e em JSON
    const outs = [];
    const io = { env: { FFPROBE_PATH: tools.ffprobe }, out: (m) => outs.push(m), err: (m) => outs.push(`ERR ${m}`) };
    assert.equal(await probeCli([vertical], io), 0);
    assert.equal(await probeCli([horizontal, '--json'], io), 0);
    assert.match(outs[0], /Resolução:\s+1080×1920/);
    assert.equal(JSON.parse(outs[1]).video.width, 1280);

    assert.deepEqual([hash(vertical), hash(horizontal)], before, 'arquivos de vídeo não foram alterados');
    assert.deepEqual(fs.readdirSync(dir).sort(), [path.basename(horizontal), path.basename(vertical)].sort(), 'nenhum arquivo extra criado');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
