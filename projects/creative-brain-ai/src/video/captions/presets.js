// Presets de identidade visual (JSON versionável em ./presets).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODES } from './modes.js';
import { ENTRIES, EXITS } from './motion.js';

export const PRESETS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'presets');

export function listPresets(dir = PRESETS_DIR) {
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')).sort();
}

const HEX = /^#[0-9a-f]{6}$/i;

/** Valida um preset e devolve a lista de problemas (vazia = válido). */
export function validatePreset(p) {
  const errs = [];
  if (!p?.name) errs.push('name ausente');
  if (!p?.font?.family) errs.push('font.family ausente');
  if (p?.font?.fallbacks !== undefined) {
    if (!Array.isArray(p.font.fallbacks)) errs.push('font.fallbacks deve ser uma lista');
    else p.font.fallbacks.forEach((f, i) => { if (!f?.family || !f?.file) errs.push(`font.fallbacks[${i}] precisa de family e file`); });
  }
  for (const k of ['text', 'active', 'accent', 'stroke', 'shadow']) if (!HEX.test(p?.colors?.[k] ?? '')) errs.push(`colors.${k} inválida`);
  for (const m of MODES) {
    const c = p?.modes?.[m];
    if (!c) { errs.push(`modes.${m} ausente`); continue; }
    if (!(c.size >= 24 && c.size <= 200)) errs.push(`modes.${m}.size fora de 24–200`);
    if (!(c.y >= 0 && c.y <= 1920)) errs.push(`modes.${m}.y fora da tela`);
    if (!ENTRIES.includes(c.entry)) errs.push(`modes.${m}.entry inválida (${ENTRIES.join(', ')})`);
    if (!EXITS.includes(c.exit)) errs.push(`modes.${m}.exit inválida (${EXITS.join(', ')})`);
    if (!['normal', 'upper'].includes(c.casing ?? 'normal')) errs.push(`modes.${m}.casing inválido`);
    if (c.box) {
      if (!HEX.test(c.box.color ?? '')) errs.push(`modes.${m}.box.color inválida`);
      if (!(c.box.padding >= 0 && c.box.padding <= 60)) errs.push(`modes.${m}.box.padding fora de 0–60`);
    }
  }
  const boxColors = new Set(MODES.map((m) => p?.modes?.[m]?.box?.color).filter(Boolean));
  if (boxColors.size > 1) errs.push('use uma única cor de caixa por preset');
  return errs;
}

export function loadPreset(name, dir = PRESETS_DIR) {
  if (!/^[a-z0-9-]+$/i.test(name)) throw new Error(`Nome de preset inválido: ${name}`);
  const file = path.join(dir, `${name}.json`);
  if (!fs.existsSync(file)) throw new Error(`Preset "${name}" não encontrado. Disponíveis: ${listPresets(dir).join(', ')}`);
  const preset = JSON.parse(fs.readFileSync(file, 'utf8'));
  const errs = validatePreset(preset);
  if (errs.length) throw new Error(`Preset "${name}" inválido: ${errs.join('; ')}`);
  return preset;
}

/**
 * Pastas onde procurar arquivos de fonte.
 * - CAPTIONS_FONTS_DIR (opcional) tem prioridade em qualquer sistema.
 * - Windows: %WINDIR%\\Fonts (comportamento original).
 * - macOS e Linux: pastas padrão do sistema e do usuário (busca em subpastas).
 */
export function defaultFontDirs({ platform = process.platform, env = process.env, home = os.homedir() } = {}) {
  if (env.CAPTIONS_FONTS_DIR?.trim()) return [env.CAPTIONS_FONTS_DIR.trim()];
  if (platform === 'win32') return [path.join(env.WINDIR ?? 'C:\\Windows', 'Fonts')];
  if (platform === 'darwin') return ['/Library/Fonts', '/System/Library/Fonts', path.join(home, 'Library', 'Fonts')];
  return ['/usr/share/fonts', '/usr/local/share/fonts', path.join(home, '.local', 'share', 'fonts'), path.join(home, '.fonts')];
}

const MAX_FONT_SEARCH_DEPTH = 4;

/** Procura `file` em `dir`: primeiro direto na pasta; se `recursive`, também em subpastas (profundidade limitada). */
function findFontFile(dir, file, recursive, depth = 0) {
  const direct = path.join(dir, file);
  if (fs.existsSync(direct)) return direct;
  if (!recursive || depth >= MAX_FONT_SEARCH_DEPTH) return null;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return null; }
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const found = findFontFile(path.join(dir, e.name), file, recursive, depth + 1);
    if (found) return found;
  }
  return null;
}

/**
 * Fase 1: confirma que o arquivo da fonte do preset existe (a checagem de glifos vem na fase 2).
 * Se a fonte principal não existir e o preset declarar `font.fallbacks`, usa a primeira alternativa encontrada
 * e devolve `fallback: true` com a família escolhida. No Windows com a fonte principal instalada, o resultado é o original.
 */
export function checkFont(preset, { fontsDir, fontsDirs, platform = process.platform, env = process.env } = {}) {
  if (!preset.font.file) return { ok: true, checked: false, family: preset.font.family };
  const dirs = fontsDir ? [fontsDir] : (fontsDirs ?? defaultFontDirs({ platform, env }));
  const recursive = platform !== 'win32';
  const candidates = [{ family: preset.font.family, file: preset.font.file }, ...(preset.font.fallbacks ?? [])];
  for (const [i, c] of candidates.entries()) {
    for (const dir of dirs) {
      const found = findFontFile(dir, c.file, recursive);
      if (found) return { ok: true, checked: true, path: found, family: c.family, file: c.file, fallback: i > 0 };
    }
  }
  return { ok: false, checked: true, path: path.join(dirs[0], preset.font.file), family: preset.font.family };
}

/** Preset com a família de fonte resolvida por `checkFont` (igual ao original quando não houve fallback). */
export function withResolvedFont(preset, font) {
  if (!font?.fallback) return preset;
  return { ...preset, font: { ...preset.font, family: font.family, file: font.file } };
}
