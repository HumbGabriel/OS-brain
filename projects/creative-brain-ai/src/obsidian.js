// Armazenamento de notas Markdown em um cofre Obsidian.
// Usa apenas módulos nativos do Node.js (20+), sem dependências externas.
import fs from 'node:fs';
import path from 'node:path';

/** Pastas existentes do CREATIVE BRAIN, por tipo de nota. Nenhuma delas é criada automaticamente. */
export const NOTE_FOLDERS = Object.freeze({
  fonte: '01 - Fontes',
  conhecimento: '02 - Conhecimento',
  conexao: '03 - Conexões',
  ideia: '04 - Ideias de Conteúdo',
  roteiro: '05 - Roteiros',
  publicado: '06 - Publicados'
});

export const NOTE_TYPES = Object.freeze(Object.keys(NOTE_FOLDERS));

const MAX_FILE_BASENAME = 80;
const MAX_DUPLICATE_SUFFIX = 999;
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])$/i;

export class ObsidianStorageError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'ObsidianStorageError';
    this.code = code;
    this.details = details;
  }
}

function defaultLogger(message) {
  console.error(`[obsidian] ${message}`);
}

function fail(logger, code, message, details) {
  const error = new ObsidianStorageError(code, message, details);
  logger(`${code}: ${message}`);
  return error;
}

function isInside(parent, child) {
  const rel = path.relative(parent, child);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function isInsideOrSame(parent, child) {
  return path.relative(parent, child) === '' || isInside(parent, child);
}

function hasDotDotSegment(p) {
  return String(p).split(/[\\/]+/).some((segment) => segment === '..');
}

function findChildDir(parent, name) {
  const wanted = name.normalize('NFC').toLowerCase();
  for (const entry of fs.readdirSync(parent, { withFileTypes: true })) {
    if (entry.isDirectory() && entry.name.normalize('NFC').toLowerCase() === wanted) {
      return path.join(parent, entry.name);
    }
  }
  return null;
}

function findVaultRoot(startDir) {
  let current = startDir;
  while (true) {
    const marker = path.join(current, '.obsidian');
    if (fs.existsSync(marker) && fs.statSync(marker).isDirectory()) return current;
    const parent = path.dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

/**
 * Converte um título em nome de arquivo seguro para Windows e para links do Obsidian.
 * Não inclui a extensão .md.
 */
export function safeFileName(title, maxLength = MAX_FILE_BASENAME) {
  let name = String(title ?? '')
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    // Proibidos no Windows: < > : " / \ | ? *  — e no Obsidian/links: # ^ [ ]
    .replace(/[<>:"/\\|?*#^[\]]/g, ' - ')
    .replace(/\s*-\s*(-\s*)+/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\-\s]+/, '')
    .replace(/[.\-\s]+$/, '');

  if (name.length > maxLength) {
    name = name.slice(0, maxLength).replace(/[.\s-]+$/, '').trim();
  }
  if (!name) name = 'Sem título';
  if (WINDOWS_RESERVED.test(name.split('.')[0])) name = `_${name}`;
  return name;
}

/** Monta um link interno do Obsidian a partir de um caminho relativo ao cofre. */
export function wikiLink(vaultRelativePath, alias) {
  const target = String(vaultRelativePath).replace(/\\/g, '/').replace(/\.md$/i, '');
  if (!alias) return `[[${target}]]`;
  const cleanAlias = String(alias).replace(/[[\]|]/g, ' ').replace(/\s+/g, ' ').trim();
  return cleanAlias && cleanAlias !== path.posix.basename(target) ? `[[${target}|${cleanAlias}]]` : `[[${target}]]`;
}

/**
 * Abre a pasta CREATIVE BRAIN de um cofre Obsidian, validando:
 * - caminho absoluto, existente, sem segmentos ".."
 * - presença de uma pasta .obsidian nela ou em uma pasta acima
 * - existência das seis pastas de notas
 */
export function openVault(rootPath, { logger = defaultLogger } = {}) {
  if (!rootPath || !String(rootPath).trim()) {
    throw fail(logger, 'VAULT_PATH_MISSING', 'OBSIDIAN_VAULT_PATH não foi configurado. Confira o arquivo .env.');
  }
  const raw = String(rootPath).trim();
  if (!path.isAbsolute(raw)) {
    throw fail(logger, 'VAULT_PATH_NOT_ABSOLUTE', `OBSIDIAN_VAULT_PATH precisa ser um caminho absoluto: ${raw}`);
  }
  if (hasDotDotSegment(raw)) {
    throw fail(logger, 'VAULT_PATH_TRAVERSAL', `OBSIDIAN_VAULT_PATH não pode conter "..": ${raw}`);
  }
  if (!fs.existsSync(raw) || !fs.statSync(raw).isDirectory()) {
    throw fail(logger, 'VAULT_PATH_NOT_FOUND', `A pasta configurada em OBSIDIAN_VAULT_PATH não existe: ${raw}`);
  }

  const root = fs.realpathSync.native(raw);
  const vaultRoot = findVaultRoot(root);
  if (!vaultRoot) {
    throw fail(logger, 'NOT_AN_OBSIDIAN_VAULT', `Nenhuma pasta .obsidian foi encontrada em ${root} nem nas pastas acima. Abra essa pasta como cofre no Obsidian primeiro.`);
  }

  const folders = {};
  const missing = [];
  for (const [type, name] of Object.entries(NOTE_FOLDERS)) {
    const dir = findChildDir(root, name);
    if (!dir) { missing.push(name); continue; }
    const real = fs.realpathSync.native(dir);
    if (!isInside(root, real)) {
      throw fail(logger, 'PATH_OUTSIDE_ROOT', `A pasta "${name}" aponta para fora de ${root} (atalho ou junção).`, { folder: real });
    }
    folders[type] = real;
  }
  if (missing.length) {
    throw fail(logger, 'FOLDERS_MISSING', `Pastas ausentes em ${root}: ${missing.join(', ')}. Elas devem existir antes de salvar notas.`, { missing });
  }

  return new ObsidianVault({ root, vaultRoot, folders, logger });
}

/** Abre o cofre a partir de process.env.OBSIDIAN_VAULT_PATH (carregue o .env antes, ex.: import 'dotenv/config'). */
export function openVaultFromEnv(options) {
  return openVault(process.env.OBSIDIAN_VAULT_PATH, options);
}

class ObsidianVault {
  constructor({ root, vaultRoot, folders, logger }) {
    this.root = root;
    this.vaultRoot = vaultRoot;
    this.folders = folders;
    this.logger = logger;
  }

  folderFor(type) {
    const dir = this.folders[type];
    if (!dir) {
      throw fail(this.logger, 'UNKNOWN_NOTE_TYPE', `Tipo de nota desconhecido: "${type}". Use um destes: ${NOTE_TYPES.join(', ')}.`);
    }
    return dir;
  }

  /** Resolve um diretório dentro da pasta do tipo, recusando qualquer saída da pasta CREATIVE BRAIN. */
  resolveTargetDir(type, subfolder) {
    const base = this.folderFor(type);
    if (!subfolder) return base;
    if (path.isAbsolute(subfolder) || hasDotDotSegment(subfolder)) {
      throw fail(this.logger, 'PATH_OUTSIDE_ROOT', `Subpasta inválida (absoluta ou com ".."): ${subfolder}`);
    }
    const segments = String(subfolder).split(/[\\/]+/).filter(Boolean).map((s) => safeFileName(s));
    const dir = path.resolve(base, ...segments);
    if (!isInsideOrSame(base, dir) || !isInside(this.root, dir)) {
      throw fail(this.logger, 'PATH_OUTSIDE_ROOT', `Subpasta fora de ${base}: ${subfolder}`);
    }
    fs.mkdirSync(dir, { recursive: true });
    const real = fs.realpathSync.native(dir);
    if (!isInside(this.root, real)) {
      throw fail(this.logger, 'PATH_OUTSIDE_ROOT', `Subpasta aponta para fora de ${this.root} (atalho ou junção): ${subfolder}`);
    }
    return real;
  }

  /** Caminho relativo ao cofre, com barras normais, como o Obsidian usa nos links. */
  vaultRelative(absPath) {
    return path.relative(this.vaultRoot, absPath).split(path.sep).join('/');
  }

  linkTo(noteOrPath, alias) {
    const abs = typeof noteOrPath === 'string' ? path.resolve(this.root, noteOrPath) : noteOrPath.filePath;
    return wikiLink(this.vaultRelative(abs), alias ?? noteOrPath?.title);
  }

  /**
   * Salva um Markdown novo em UTF-8. Nunca sobrescreve: se o nome existir, usa "Nome (2).md", "Nome (3).md"...
   * Retorna { filePath, vaultPath, fileName, link, title }.
   */
  saveMarkdown({ type, title, markdown, subfolder }) {
    if (typeof markdown !== 'string' || !markdown.trim()) {
      throw fail(this.logger, 'EMPTY_NOTE', `A nota "${title}" está vazia e não foi salva.`);
    }
    const dir = this.resolveTargetDir(type, subfolder);
    const base = safeFileName(title);
    // O Obsidian (e o Windows) tratam "Nota.md" e "nota.md" como o mesmo nome. Em sistemas que diferenciam
    // maiúsculas (Linux, alguns volumes do macOS), também tratamos como colisão, para o cofre continuar
    // sincronizável com o Windows. No Windows o resultado é o mesmo de antes (o 'wx' já falhava).
    const taken = new Set();
    try { for (const f of fs.readdirSync(dir)) taken.add(f.normalize('NFC').toLowerCase()); } catch { /* pasta nova */ }

    for (let n = 1; n <= MAX_DUPLICATE_SUFFIX; n += 1) {
      const fileName = n === 1 ? `${base}.md` : `${base} (${n}).md`;
      if (taken.has(fileName.normalize('NFC').toLowerCase())) continue;
      const filePath = path.join(dir, fileName);
      if (!isInside(this.root, filePath)) {
        throw fail(this.logger, 'PATH_OUTSIDE_ROOT', `Destino fora de ${this.root}: ${filePath}`);
      }
      let fd;
      try {
        fd = fs.openSync(filePath, 'wx'); // falha se já existir: sem sobrescrita, sem corrida
      } catch (error) {
        if (error.code === 'EEXIST') continue;
        throw fail(this.logger, 'WRITE_FAILED', `Não foi possível criar ${filePath}: ${error.message}`, { cause: error.code });
      }
      try {
        fs.writeFileSync(fd, markdown, { encoding: 'utf8' });
      } catch (error) {
        try { fs.closeSync(fd); fd = undefined; fs.unlinkSync(filePath); } catch { /* melhor esforço */ }
        throw fail(this.logger, 'WRITE_FAILED', `Falha ao gravar ${filePath}: ${error.message}`, { cause: error.code });
      } finally {
        if (fd !== undefined) fs.closeSync(fd);
      }
      const vaultPath = this.vaultRelative(filePath);
      return { filePath, vaultPath, fileName, title, link: wikiLink(vaultPath, title) };
    }
    throw fail(this.logger, 'NAME_EXHAUSTED', `Já existem ${MAX_DUPLICATE_SUFFIX} notas chamadas "${base}" em ${dir}.`);
  }

  /** Procura, na pasta do tipo (sem subpastas), uma nota cujo frontmatter tenha `id: "<id>"`. */
  findNoteById(type, id) {
    const dir = this.folderFor(type);
    const needle = `id: ${JSON.stringify(String(id))}`;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.md')) continue;
      const filePath = path.join(dir, entry.name);
      const head = fs.readFileSync(filePath, 'utf8').slice(0, 2000);
      const frontmatter = head.startsWith('---') ? head.split(/\r?\n---/)[0] : '';
      if (frontmatter.split(/\r?\n/).some((line) => line.trim() === needle)) {
        const vaultPath = this.vaultRelative(filePath);
        return { filePath, vaultPath, fileName: entry.name, link: wikiLink(vaultPath) };
      }
    }
    return null;
  }
}
