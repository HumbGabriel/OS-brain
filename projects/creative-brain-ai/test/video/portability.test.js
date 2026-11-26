// Portabilidade: busca de fontes e do Python da transcrição. O comportamento no Windows é o original.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkFont, defaultFontDirs, validatePreset, withResolvedFont, loadPreset } from '../../src/video/captions/presets.js';
import { resolvePython } from '../../src/video/transcribe-cli.js';

const preset = (font) => ({ name: 'x', font });

function tmpDir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'creative-brain-port-')); }

test('defaultFontDirs: Windows usa só %WINDIR%\\Fonts; CAPTIONS_FONTS_DIR tem prioridade', () => {
  assert.deepEqual(defaultFontDirs({ platform: 'win32', env: { WINDIR: 'D:\\Win' } }), [path.join('D:\\Win', 'Fonts')]);
  assert.deepEqual(defaultFontDirs({ platform: 'win32', env: {} }), [path.join('C:\\Windows', 'Fonts')]);
  assert.deepEqual(defaultFontDirs({ platform: 'linux', env: { CAPTIONS_FONTS_DIR: ' /f ' } }), ['/f']);
  assert.ok(defaultFontDirs({ platform: 'linux', env: {}, home: '/h' }).includes('/usr/share/fonts'));
  assert.ok(defaultFontDirs({ platform: 'darwin', env: {}, home: '/h' }).includes('/Library/Fonts'));
});

test('checkFont: fonte principal encontrada = resultado original, sem fallback', () => {
  const dir = tmpDir();
  try {
    fs.writeFileSync(path.join(dir, 'principal.ttf'), '');
    const r = checkFont(preset({ family: 'Principal', file: 'principal.ttf', fallbacks: [{ family: 'Livre', file: 'livre.ttf' }] }), { fontsDir: dir, platform: 'win32' });
    assert.deepEqual([r.ok, r.fallback, r.family, r.path], [true, false, 'Principal', path.join(dir, 'principal.ttf')]);
    const p = loadPreset('limpo');
    assert.equal(withResolvedFont(p, r), p, 'sem fallback o preset não é alterado');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('checkFont: usa a primeira alternativa livre encontrada e avisa (fallback: true)', () => {
  const dir = tmpDir();
  try {
    fs.mkdirSync(path.join(dir, 'truetype', 'livre'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'truetype', 'livre', 'livre.ttf'), '');
    const p = preset({ family: 'Ausente', file: 'ausente.ttf', fallbacks: [{ family: 'Outra', file: 'outra.ttf' }, { family: 'Livre', file: 'livre.ttf' }] });
    const r = checkFont(p, { fontsDirs: [dir], platform: 'linux' });
    assert.deepEqual([r.ok, r.fallback, r.family], [true, true, 'Livre']);
    assert.equal(withResolvedFont(p, r).font.family, 'Livre');
    assert.equal(p.font.family, 'Ausente', 'o preset original não é modificado');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('checkFont: no Windows não procura em subpastas e informa o caminho esperado quando falta', () => {
  const dir = tmpDir();
  try {
    fs.mkdirSync(path.join(dir, 'sub'));
    fs.writeFileSync(path.join(dir, 'sub', 'f.ttf'), '');
    const r = checkFont(preset({ family: 'F', file: 'f.ttf' }), { fontsDir: dir, platform: 'win32' });
    assert.deepEqual([r.ok, r.path], [false, path.join(dir, 'f.ttf')]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('validatePreset: fallbacks precisam de family e file; presets do projeto declaram alternativas livres', () => {
  const base = loadPreset('limpo');
  assert.ok(validatePreset({ ...base, font: { ...base.font, fallbacks: [{ family: 'X' }] } }).some((e) => e.includes('fallbacks[0]')));
  for (const name of ['limpo', 'contraste', 'marca-teste']) {
    const p = loadPreset(name);
    assert.equal(p.font.family, 'Segoe UI Black', `${name}: fonte principal aprovada preservada`);
    assert.ok(p.font.fallbacks.length >= 1, `${name}: tem alternativa livre`);
  }
});

test('resolvePython: TRANSCRIBE_PYTHON primeiro; Windows mantém o uv; outros sistemas usam uv ou python3', () => {
  assert.equal(resolvePython({ TRANSCRIBE_PYTHON: ' "C:\\py\\python.exe" ' }, { platform: 'win32' }), 'C:\\py\\python.exe');
  const dir = tmpDir();
  try {
    const win = path.join(dir, 'AppData');
    fs.mkdirSync(path.join(win, 'uv', 'python', 'cpython-3.12.9-windows-x86_64-none'), { recursive: true });
    assert.equal(resolvePython({ APPDATA: win }, { platform: 'win32' }), path.join(win, 'uv', 'python', 'cpython-3.12.9-windows-x86_64-none', 'python.exe'));
    assert.throws(() => resolvePython({ APPDATA: path.join(dir, 'nada') }, { platform: 'win32' }), /TRANSCRIBE_PYTHON/);
    assert.equal(resolvePython({}, { platform: 'linux', home: path.join(dir, 'home-vazio') }), 'python3');
    const bin = path.join(dir, 'xdg', 'uv', 'python', 'cpython-3.12.9-linux-x86_64-gnu', 'bin');
    fs.mkdirSync(bin, { recursive: true });
    fs.writeFileSync(path.join(bin, 'python3'), '');
    assert.equal(resolvePython({ XDG_DATA_HOME: path.join(dir, 'xdg') }, { platform: 'linux' }), path.join(bin, 'python3'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
