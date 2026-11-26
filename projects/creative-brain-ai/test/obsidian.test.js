// Testes da integração com o Obsidian. Usam somente uma pasta temporária do sistema;
// o cofre real configurado em OBSIDIAN_VAULT_PATH nunca é lido nem alterado.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openVault, safeFileName, wikiLink, NOTE_FOLDERS, ObsidianStorageError } from '../src/obsidian.js';
import { buildNote, saveNote, createNoteId, normalizeTag } from '../src/note-templates.js';

const silent = () => {};
let tmp;
let vaultRoot;
let brain;

function makeVault(base, { obsidian = true, folders = Object.values(NOTE_FOLDERS) } = {}) {
  const vault = path.join(base, 'cofre');
  const root = path.join(vault, 'CREATIVE BRAIN');
  fs.mkdirSync(root, { recursive: true });
  if (obsidian) fs.mkdirSync(path.join(vault, '.obsidian'), { recursive: true });
  for (const f of folders) fs.mkdirSync(path.join(root, f), { recursive: true });
  return { vault, root };
}

function listAll(dir) {
  return fs.readdirSync(dir, { recursive: true }).map(String).sort();
}

before(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'creative-brain-test-'));
  ({ vault: vaultRoot, root: brain } = makeVault(tmp));
});

after(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('abre o cofre e localiza a pasta .obsidian acima de CREATIVE BRAIN', () => {
  const vault = openVault(brain, { logger: silent });
  assert.equal(vault.root, fs.realpathSync.native(brain));
  assert.equal(vault.vaultRoot, fs.realpathSync.native(vaultRoot));
  assert.equal(Object.keys(vault.folders).length, 6);
});

test('rejeita caminho ausente, relativo, inexistente, com ".." ou fora de um cofre', () => {
  const cases = [
    [undefined, 'VAULT_PATH_MISSING'],
    ['CREATIVE BRAIN', 'VAULT_PATH_NOT_ABSOLUTE'],
    [path.join(tmp, 'nao-existe'), 'VAULT_PATH_NOT_FOUND'],
    [`${brain}${path.sep}..${path.sep}CREATIVE BRAIN`, 'VAULT_PATH_TRAVERSAL']
  ];
  for (const [input, code] of cases) {
    assert.throws(() => openVault(input, { logger: silent }), (e) => e instanceof ObsidianStorageError && e.code === code, String(input));
  }

  const noVault = makeVault(path.join(tmp, 'sem-obsidian'), { obsidian: false });
  assert.throws(() => openVault(noVault.root, { logger: silent }), { code: 'NOT_AN_OBSIDIAN_VAULT' });
});

test('rejeita cofre sem as pastas obrigatórias e não as cria', () => {
  const partial = makeVault(path.join(tmp, 'parcial'), { folders: ['01 - Fontes'] });
  assert.throws(() => openVault(partial.root, { logger: silent }), (e) => e.code === 'FOLDERS_MISSING' && e.details.missing.length === 5);
  assert.deepEqual(fs.readdirSync(partial.root), ['01 - Fontes']);
});

test('registra os erros pelo logger informado', () => {
  const messages = [];
  assert.throws(() => openVault(path.join(tmp, 'nao-existe'), { logger: (m) => messages.push(m) }));
  assert.equal(messages.length, 1);
  assert.match(messages[0], /^VAULT_PATH_NOT_FOUND: /);
});

test('gera nomes de arquivo seguros para Windows', () => {
  assert.equal(safeFileName('Como: criar <ideias>? "rápido" | já*'), 'Como - criar - ideias - rápido - já');
  assert.equal(safeFileName('CON'), '_CON');
  assert.equal(safeFileName('lpt1.txt'), '_lpt1.txt');
  assert.equal(safeFileName('  fim com pontos...  '), 'fim com pontos');
  assert.equal(safeFileName('../../etc/passwd'), 'etc - passwd');
  assert.equal(safeFileName('tag #x [[link]] ^bloco'), 'tag - x - link - bloco');
  assert.equal(safeFileName(''), 'Sem título');
  assert.equal(safeFileName('a\u0000b\nc'), 'a b c');
  assert.ok(safeFileName('x'.repeat(300)).length <= 80);
});

test('salva Markdown em UTF-8 com metadados YAML e seções separadas', () => {
  const vault = openVault(brain, { logger: silent });
  const saved = saveNote(vault, {
    type: 'fonte',
    title: 'Criatividade: ação e reação',
    sourceUrl: 'https://www.youtube.com/watch?v=abc123XYZ',
    tags: ['Criatividade', '#Processo Criativo', '2026'],
    related: ['[[CREATIVE BRAIN/02 - Conhecimento/Ciclo criativo]]'],
    claims: ['A rotina diária aumenta a produção.'],
    interpretations: [{ text: 'Constância parece pesar mais que inspiração.', source: '[[Criatividade - ação e reação]]' }],
    ideas: ['Série de vídeos “30 dias criando”.']
  });

  assert.equal(saved.fileName, 'Criatividade - ação e reação.md');
  assert.equal(path.dirname(saved.filePath), vault.folders.fonte);
  assert.equal(saved.vaultPath, 'CREATIVE BRAIN/01 - Fontes/Criatividade - ação e reação.md');
  assert.equal(saved.link, '[[CREATIVE BRAIN/01 - Fontes/Criatividade - ação e reação|Criatividade: ação e reação]]');

  const bytes = fs.readFileSync(saved.filePath);
  assert.notEqual(bytes[0], 0xef, 'sem BOM');
  const md = bytes.toString('utf8');
  assert.ok(md.includes('ação') && md.includes('“30 dias criando”'));
  assert.match(md, /^---\nid: "src-[0-9a-f]{16}"\ntitle: "Criatividade: ação e reação"\ntype: "fonte"\ncreated: \d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\n/);
  assert.ok(md.includes('source_url: "https://www.youtube.com/watch?v=abc123XYZ"'));
  assert.ok(md.includes('tags:\n  - "creative-brain"\n  - "tipo/fonte"\n  - "criatividade"\n  - "processo-criativo"\n'));
  assert.ok(!md.includes('"2026"'), 'tag só numérica é descartada');
  assert.ok(md.includes('related:\n  - "[[CREATIVE BRAIN/02 - Conhecimento/Ciclo criativo]]"'));
  assert.ok(md.includes('has_user_opinion: false'));

  const order = ['## O que a fonte afirma', '## Interpretações da IA', '## Ideias criativas propostas', '## Notas relacionadas']
    .map((h) => md.indexOf(h));
  assert.ok(order.every((i, k) => i > 0 && (k === 0 || i > order[k - 1])), 'seções presentes e em ordem');
  assert.ok(md.includes('- Constância parece pesar mais que inspiração. — origem: [[Criatividade - ação e reação]]'));
  assert.ok(!md.includes('## Minhas opiniões'), 'sem opinião quando não fornecida');
});

test('inclui "Minhas opiniões" apenas quando fornecidas explicitamente', () => {
  const without = buildNote({ type: 'ideia', title: 'X', userOpinions: [] }).markdown;
  assert.ok(!without.includes('## Minhas opiniões'));
  const withOp = buildNote({ type: 'ideia', title: 'X', userOpinions: ['Gostei muito.'] }).markdown;
  assert.ok(withOp.includes('## Minhas opiniões') && withOp.includes('- Gostei muito.'));
  assert.ok(withOp.includes('has_user_opinion: true'));
});

test('nunca sobrescreve notas existentes', () => {
  const vault = openVault(brain, { logger: silent });
  const first = saveNote(vault, { type: 'roteiro', title: 'Roteiro piloto', content: 'Versão 1' });
  const second = saveNote(vault, { type: 'roteiro', title: 'Roteiro piloto', content: 'Versão 2' });
  const third = saveNote(vault, { type: 'roteiro', title: 'roteiro PILOTO', content: 'Versão 3' });

  assert.equal(first.fileName, 'Roteiro piloto.md');
  assert.equal(second.fileName, 'Roteiro piloto (2).md');
  assert.ok(fs.readFileSync(first.filePath, 'utf8').includes('Versão 1'));
  assert.ok(fs.readFileSync(second.filePath, 'utf8').includes('## Roteiro\n\nVersão 2'));
  assert.notEqual(third.filePath.toLowerCase(), first.filePath.toLowerCase());
  assert.ok(fs.readFileSync(third.filePath, 'utf8').includes('Versão 3'));
});

test('impede escrita fora de CREATIVE BRAIN por subpastas com ".." ou absolutas', () => {
  const vault = openVault(brain, { logger: silent });
  const before = listAll(tmp);
  for (const subfolder of ['..', '../..', '..\\..\\fora', 'ok/../../..', path.join(tmp, 'fora')]) {
    assert.throws(
      () => saveNote(vault, { type: 'ideia', title: 'Fuga', ideas: ['x'] }, { subfolder }),
      { code: 'PATH_OUTSIDE_ROOT' },
      subfolder
    );
  }
  assert.deepEqual(listAll(tmp), before, 'nada foi criado');

  const inside = saveNote(vault, { type: 'ideia', title: 'Dentro', ideas: ['x'] }, { subfolder: 'YouTube/2026' });
  assert.equal(inside.vaultPath, 'CREATIVE BRAIN/04 - Ideias de Conteúdo/YouTube/2026/Dentro.md');
});

test('impede escrita por junção que aponta para fora da pasta', (t) => {
  const vault = openVault(brain, { logger: silent });
  const outside = path.join(tmp, 'alvo-externo');
  fs.mkdirSync(outside);
  const junction = path.join(vault.folders.conexao, 'atalho');
  try {
    fs.symlinkSync(outside, junction, 'junction');
  } catch (error) {
    t.skip(`não foi possível criar junção/symlink neste sistema: ${error.code}`);
    return;
  }
  assert.throws(() => saveNote(vault, { type: 'conexao', title: 'Via atalho' }, { subfolder: 'atalho' }), { code: 'PATH_OUTSIDE_ROOT' });
  assert.deepEqual(fs.readdirSync(outside), []);
});

test('tipo desconhecido e nota vazia são recusados', () => {
  const vault = openVault(brain, { logger: silent });
  assert.throws(() => vault.saveMarkdown({ type: 'outro', title: 'x', markdown: 'x' }), { code: 'UNKNOWN_NOTE_TYPE' });
  assert.throws(() => vault.saveMarkdown({ type: 'fonte', title: 'x', markdown: '  ' }), { code: 'EMPTY_NOTE' });
});

test('ID é estável para a mesma fonte e localizável no cofre', () => {
  const a = createNoteId('fonte', 'https://youtu.be/abc123XYZ');
  const b = createNoteId('fonte', 'https://www.youtube.com/watch?v=abc123XYZ&t=30s');
  const c = createNoteId('fonte', 'https://www.youtube.com/watch?v=outro');
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.notEqual(createNoteId('ideia'), createNoteId('ideia'));

  const vault = openVault(brain, { logger: silent });
  const found = vault.findNoteById('fonte', a);
  assert.equal(found?.fileName, 'Criatividade - ação e reação.md');
  assert.equal(vault.findNoteById('fonte', 'src-inexistente'), null);
});

test('links internos e tags compatíveis com o Obsidian', () => {
  assert.equal(wikiLink('CREATIVE BRAIN\\05 - Roteiros\\Nota.md'), '[[CREATIVE BRAIN/05 - Roteiros/Nota]]');
  assert.equal(wikiLink('A/Nota.md', 'Nota'), '[[A/Nota]]');
  assert.equal(wikiLink('A/Nota.md', 'Rótulo | com [colchetes]'), '[[A/Nota|Rótulo com colchetes]]');
  assert.equal(normalizeTag('#Ideias de Vídeo!'), 'ideias-de-vídeo');
  assert.equal(normalizeTag('123'), null);
});
