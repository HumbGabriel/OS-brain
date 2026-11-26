// npm run video:transcribe -- "CAMINHO_DO_VIDEO.mp4" "PASTA_DE_SAIDA" [--model small]
// Executa tools/transcribe/transcribe.py com o Python 3.12 (uv no Windows; veja resolvePython), sem shell.
// As bibliotecas ficam isoladas em tools/transcribe/site-packages (PYTHONPATH), sem venv:
// o Smart App Control do Windows bloqueia o python.exe que o venv cria.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkInputFile } from './probe.js';
import { resolveTool } from './tools.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TOOL_DIR = path.join(ROOT, 'tools', 'transcribe');
const USAGE = 'Uso: npm run video:transcribe -- "VIDEO.mp4" "PASTA_DE_SAIDA" [--model small|base|medium]';

/**
 * Python usado na transcrição.
 * - TRANSCRIBE_PYTHON tem prioridade em qualquer sistema.
 * - Windows (comportamento original): Python 3.12 do uv em %APPDATA%\\uv\\python.
 * - macOS/Linux: Python 3.12 do uv em $XDG_DATA_HOME/uv/python (ou ~/.local/share/uv/python); senão, `python3` do PATH.
 */
export function resolvePython(env = process.env, { platform = process.platform, home = os.homedir() } = {}) {
  const configured = env.TRANSCRIBE_PYTHON?.trim().replace(/^"|"$/g, '');
  if (configured) return configured;
  if (platform === 'win32') {
    const uvRoot = path.join(env.APPDATA ?? '', 'uv', 'python');
    const dir = fs.existsSync(uvRoot) ? fs.readdirSync(uvRoot).filter((d) => d.startsWith('cpython-3.12')).sort().at(-1) : null;
    if (!dir) throw new Error('Python 3.12 do uv não encontrado. Defina TRANSCRIBE_PYTHON com o caminho do python.exe.');
    return path.join(uvRoot, dir, 'python.exe');
  }
  const uvRoot = path.join(env.XDG_DATA_HOME?.trim() || path.join(home, '.local', 'share'), 'uv', 'python');
  const dir = fs.existsSync(uvRoot) ? fs.readdirSync(uvRoot).filter((d) => d.startsWith('cpython-3.12')).sort().at(-1) : null;
  if (dir && fs.existsSync(path.join(uvRoot, dir, 'bin', 'python3'))) return path.join(uvRoot, dir, 'bin', 'python3');
  return 'python3';
}

export function buildTranscribeArgs(input, outputDir, model, ffmpeg) {
  return ['-B', path.join(TOOL_DIR, 'transcribe.py'), path.resolve(input), path.resolve(outputDir), '--model', model, '--ffmpeg', ffmpeg];
}

async function loadEnvFile() {
  process.env.DOTENV_CONFIG_QUIET ??= 'true';
  try { await import('dotenv/config'); } catch { /* sem dotenv: usa o ambiente atual */ }
}

export async function main(argv = process.argv.slice(2), env = process.env) {
  const modelIdx = argv.indexOf('--model');
  const model = modelIdx >= 0 ? argv[modelIdx + 1] : 'small';
  const positional = argv.filter((a, i) => !a.startsWith('--') && (modelIdx < 0 || i !== modelIdx + 1));
  if (positional.length !== 2 || !/^[a-z0-9.-]+$/i.test(model ?? '')) { console.error(USAGE); return 2; }

  let input;
  try { input = checkInputFile(positional[0]).abs; } catch (e) { console.error(`ERRO [${e.code}]: ${e.message}`); return 2; }
  let python;
  let ffmpeg;
  try {
    python = resolvePython(env);
    ffmpeg = resolveTool('ffmpeg', { env });
  } catch (e) { console.error(`ERRO${e.code ? ` [${e.code}]` : ''}: ${e.message}`); return 1; }
  const childEnv = { ...env, PYTHONPATH: path.join(TOOL_DIR, 'site-packages'), PYTHONIOENCODING: 'utf-8', HF_HUB_DISABLE_TELEMETRY: '1' };

  return new Promise((resolve) => {
    const child = spawn(python, buildTranscribeArgs(input, positional[1], model, ffmpeg), { shell: false, windowsHide: true, env: childEnv, stdio: 'inherit' });
    child.on('error', (e) => { console.error(`ERRO: não foi possível executar o Python (${e.message}).`); resolve(1); });
    child.on('close', (code) => resolve(code ?? 1));
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await loadEnvFile();
  process.exitCode = await main();
}
