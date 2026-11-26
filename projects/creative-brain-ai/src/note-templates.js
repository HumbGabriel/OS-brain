// Modelos de notas Markdown com frontmatter YAML para o CREATIVE BRAIN.
// Mantém separados: o que a fonte afirma, interpretações da IA, ideias criativas e opiniões do usuário.
import crypto from 'node:crypto';
import { NOTE_TYPES } from './obsidian.js';

const TYPE_LABELS = Object.freeze({
  fonte: 'Fonte',
  conhecimento: 'Conhecimento',
  conexao: 'Conexão',
  ideia: 'Ideia de conteúdo',
  roteiro: 'Roteiro',
  publicado: 'Publicado'
});

const ID_PREFIX = Object.freeze({
  fonte: 'src', conhecimento: 'con', conexao: 'cnx', ideia: 'ide', roteiro: 'rot', publicado: 'pub'
});

/** Normaliza URLs de fonte para que a mesma fonte gere sempre o mesmo ID. */
export function normalizeSourceUrl(url) {
  try {
    const u = new URL(String(url).trim());
    const host = u.hostname.toLowerCase().replace(/^(www\.|m\.)/, '');
    if (host === 'youtu.be') return `youtube:${u.pathname.slice(1)}`;
    if (host === 'youtube.com' && u.searchParams.get('v')) return `youtube:${u.searchParams.get('v')}`;
    if (host === 'youtube.com' && u.pathname.startsWith('/shorts/')) return `youtube:${u.pathname.split('/')[2]}`;
    u.hash = '';
    return `${u.protocol}//${host}${u.pathname.replace(/\/+$/, '')}${u.search}`;
  } catch {
    return String(url).trim();
  }
}

/**
 * ID único e estável. Quando há URL de fonte, o ID é derivado dela (mesma fonte → mesmo ID);
 * caso contrário é aleatório e deve ser preservado no frontmatter depois de criado.
 */
export function createNoteId(type, sourceUrl) {
  const prefix = ID_PREFIX[type] ?? 'note';
  if (sourceUrl) {
    const hash = crypto.createHash('sha256').update(`${type}|${normalizeSourceUrl(sourceUrl)}`).digest('hex');
    return `${prefix}-${hash.slice(0, 16)}`;
  }
  return `${prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

/** Data/hora local de São Paulo no formato aceito pelas propriedades do Obsidian (YYYY-MM-DDTHH:mm:ss). */
export function formatCreated(date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }).format(date).replace(' ', 'T');
}

/** Tags no formato do Obsidian: sem "#", sem espaços, só letras, números, _, - e /. */
export function normalizeTag(tag) {
  const clean = String(tag ?? '')
    .normalize('NFC')
    .trim()
    .replace(/^#+/, '')
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}_\-/]/gu, '')
    .replace(/\/{2,}/g, '/')
    .replace(/^\/|\/$/g, '')
    .toLowerCase();
  if (!clean || /^[0-9/]+$/.test(clean)) return null; // o Obsidian não aceita tags só numéricas
  return clean;
}

// YAML 1.2 aceita strings JSON entre aspas duplas, o que evita problemas com ":", "#", "[[...]]" e acentos.
function yamlValue(value) {
  return JSON.stringify(String(value));
}

function yamlList(key, items) {
  if (!items.length) return [`${key}: []`];
  return [`${key}:`, ...items.map((item) => `  - ${yamlValue(item)}`)];
}

function uniq(items) {
  return [...new Set(items.filter(Boolean))];
}

function toList(value) {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

/** Item pode ser texto ou { text, source } — source é um link [[...]] ou URL que aponta à origem. */
function renderItems(items, emptyText) {
  const list = toList(items).filter((item) => (typeof item === 'string' ? item.trim() : item?.text?.trim()));
  if (!list.length) return [`_${emptyText}_`];
  return list.map((item) => {
    if (typeof item === 'string') return `- ${item.trim()}`;
    const origin = item.source ? ` — origem: ${item.source}` : '';
    return `- ${item.text.trim()}${origin}`;
  });
}

/**
 * Gera o Markdown completo de uma nota.
 *
 * @param {object} note
 * @param {string} note.type             fonte | conhecimento | conexao | ideia | roteiro | publicado
 * @param {string} note.title
 * @param {string} [note.id]             reutilize o ID existente ao regenerar uma nota
 * @param {Date}   [note.createdAt]
 * @param {string} [note.sourceUrl]      URL da fonte original, quando aplicável
 * @param {string[]} [note.tags]
 * @param {string[]} [note.related]      links [[...]] para notas relacionadas
 * @param {string[]} [note.sources]      links [[...]] para notas-fonte que originaram esta nota
 * @param {Array<string|{text,source}>} [note.claims]           o que a fonte original afirma
 * @param {Array<string|{text,source}>} [note.interpretations]  interpretações geradas pela IA
 * @param {Array<string|{text,source}>} [note.ideas]            ideias criativas propostas
 * @param {Array<string>} [note.userOpinions]  opiniões do usuário — só incluídas se fornecidas explicitamente
 * @param {string} [note.content]        texto livre (ex.: corpo do roteiro)
 * @param {object} [note.extra]          propriedades extras simples (string/número/booleano) para o YAML
 * @returns {{ id: string, markdown: string }}
 */
export function buildNote(note) {
  const { type, title } = note;
  if (!NOTE_TYPES.includes(type)) {
    throw new Error(`Tipo de nota desconhecido: "${type}". Use um destes: ${NOTE_TYPES.join(', ')}.`);
  }
  if (!title || !String(title).trim()) throw new Error('A nota precisa de um título.');

  const id = note.id || createNoteId(type, note.sourceUrl);
  const tags = uniq(['creative-brain', `tipo/${type}`, ...toList(note.tags)].map(normalizeTag));
  const related = uniq(toList(note.related));
  const sources = uniq(toList(note.sources));
  const opinions = toList(note.userOpinions).filter((o) => typeof o === 'string' && o.trim());
  const aiSections = [['interpretacoes', note.interpretations], ['ideias', note.ideas]]
    .filter(([, items]) => toList(items).length > 0)
    .map(([key]) => key);

  const yaml = [
    '---',
    `id: ${yamlValue(id)}`,
    `title: ${yamlValue(String(title).trim())}`,
    `type: ${yamlValue(type)}`,
    `created: ${formatCreated(note.createdAt)}`,
    ...(note.sourceUrl ? [`source_url: ${yamlValue(note.sourceUrl)}`] : []),
    ...yamlList('tags', tags),
    ...yamlList('related', related),
    ...(sources.length ? yamlList('sources', sources) : []),
    ...yamlList('ai_generated', aiSections),
    `has_user_opinion: ${opinions.length > 0}`
  ];
  for (const [key, value] of Object.entries(note.extra ?? {})) {
    if (!/^[a-z][a-z0-9_]*$/i.test(key) || ['id', 'title', 'type', 'created', 'tags', 'related'].includes(key)) continue;
    if (['number', 'boolean'].includes(typeof value)) yaml.push(`${key}: ${value}`);
    else if (typeof value === 'string') yaml.push(`${key}: ${yamlValue(value)}`);
  }
  yaml.push('---');

  const body = [
    '',
    `# ${String(title).trim()}`,
    '',
    `> Tipo: **${TYPE_LABELS[type]}**${note.sourceUrl ? ` · Fonte: <${note.sourceUrl}>` : ''}`,
    ''
  ];

  if (sources.length) {
    body.push('## Origem', '', ...sources.map((s) => `- ${s}`), '');
  }

  body.push(
    '## O que a fonte afirma',
    '',
    '> [!quote] Conteúdo atribuído à fonte original, sem interpretação.',
    '',
    ...renderItems(note.claims, 'Nenhuma afirmação registrada.'),
    '',
    '## Interpretações da IA',
    '',
    '> [!info] Gerado por IA — pode conter erros; confira na fonte.',
    '',
    ...renderItems(note.interpretations, 'Nenhuma interpretação registrada.'),
    '',
    '## Ideias criativas propostas',
    '',
    '> [!tip] Sugestões originais, não afirmadas pela fonte.',
    '',
    ...renderItems(note.ideas, 'Nenhuma ideia registrada.'),
    ''
  );

  if (opinions.length) {
    body.push('## Minhas opiniões', '', '> [!note] Escrito por mim.', '', ...opinions.map((o) => `- ${o.trim()}`), '');
  }

  if (note.content && String(note.content).trim()) {
    body.push(type === 'roteiro' ? '## Roteiro' : '## Conteúdo', '', String(note.content).trim(), '');
  }

  body.push('## Notas relacionadas', '', ...(related.length ? related.map((r) => `- ${r}`) : ['_Nenhuma nota relacionada._']), '');

  return { id, markdown: `${[...yaml, ...body].join('\n').trimEnd()}\n` };
}

/** Atalho: gera a nota e a salva no cofre. Retorna os dados do arquivo salvo + id. */
export function saveNote(vault, note, { subfolder } = {}) {
  const { id, markdown } = buildNote(note);
  const saved = vault.saveMarkdown({ type: note.type, title: note.title, markdown, subfolder });
  return { ...saved, id };
}
