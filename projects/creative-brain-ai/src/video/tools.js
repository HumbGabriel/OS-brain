// Localiza e executa FFmpeg/FFprobe com segurança: sem shell, argumentos em lista, tempo limite.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';

export class VideoToolError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'VideoToolError';
    this.code = code;
    this.details = details;
  }
}

const ENV_VAR = { ffmpeg: 'FFMPEG_PATH', ffprobe: 'FFPROBE_PATH' };

function isFile(p) {
  try { return fs.statSync(p).isFile(); } catch { return false; }
}

// No Windows aceitamos só .exe: arquivos .cmd/.bat exigiriam um shell para executar.
function executableNames(name, env, platform) {
  return platform === 'win32' ? [`${name}.exe`] : [name];
}

/** Procura um executável nas pastas do PATH (sem executar nada). */
export function findOnPath(name, { env = process.env, platform = process.platform } = {}) {
  const dirs = String(env.PATH ?? env.Path ?? '').split(path.delimiter).map((d) => d.trim().replace(/^"|"$/g, '')).filter(Boolean);
  for (const dir of dirs) {
    for (const file of executableNames(name, env, platform)) {
      const candidate = path.join(dir, file);
      if (isFile(candidate)) return candidate;
    }
  }
  return null;
}

/**
 * Resolve o caminho de ffmpeg ou ffprobe.
 * Ordem: variável FFMPEG_PATH/FFPROBE_PATH → (ffprobe) mesma pasta de FFMPEG_PATH → PATH do sistema.
 */
export function resolveTool(name, { env = process.env, platform = process.platform } = {}) {
  if (!ENV_VAR[name]) throw new VideoToolError('UNKNOWN_TOOL', `Ferramenta desconhecida: ${name}`);
  const configured = env[ENV_VAR[name]]?.trim().replace(/^"|"$/g, '');
  if (configured) {
    if (!isFile(configured)) {
      throw new VideoToolError('TOOL_NOT_FOUND', `${ENV_VAR[name]} aponta para um arquivo inexistente: ${configured}`);
    }
    return configured;
  }
  if (name === 'ffprobe' && env.FFMPEG_PATH?.trim()) {
    const dir = path.dirname(env.FFMPEG_PATH.trim().replace(/^"|"$/g, ''));
    for (const file of executableNames('ffprobe', env, platform)) {
      const sibling = path.join(dir, file);
      if (isFile(sibling)) return sibling;
    }
  }
  const found = findOnPath(name, { env, platform });
  if (found) return found;
  throw new VideoToolError(
    'TOOL_NOT_FOUND',
    `${name} não encontrado. Abra um novo terminal (o PATH pode ter mudado após a instalação) ou defina ${ENV_VAR[name]} no .env com o caminho completo do executável.`
  );
}

/**
 * Executa uma ferramenta SEM shell: o caminho do arquivo vai como argumento isolado,
 * então espaços, aspas, &, %, ^ e outros caracteres não são interpretados.
 */
export function runTool(executable, args, { timeoutMs = 60_000, execFileImpl = execFile, cwd } = {}) {
  if (!Array.isArray(args)) return Promise.reject(new VideoToolError('INVALID_ARGS', 'Os argumentos devem ser uma lista.'));
  return new Promise((resolve, reject) => {
    execFileImpl(executable, args, {
      shell: false,
      windowsHide: true,
      timeout: timeoutMs,
      maxBuffer: 16 * 1024 * 1024,
      encoding: 'utf8',
      ...(cwd ? { cwd } : {})
    }, (error, stdout, stderr) => {
      if (!error) return resolve({ stdout, stderr });
      if (error.code === 'ENOENT') {
        return reject(new VideoToolError('TOOL_NOT_FOUND', `Não foi possível executar ${executable}.`));
      }
      if (error.killed || error.signal === 'SIGTERM') {
        return reject(new VideoToolError('TOOL_TIMEOUT', `${path.basename(executable)} excedeu o tempo limite de ${Math.round(timeoutMs / 1000)} s.`));
      }
      const detail = String(stderr || error.message).trim().split(/\r?\n/).slice(-3).join(' ');
      return reject(new VideoToolError('TOOL_FAILED', `${path.basename(executable)} falhou (código ${error.code}): ${detail}`, { exitCode: error.code }));
    });
  });
}
