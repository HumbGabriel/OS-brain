// Testes da ingestão por URL. Nenhum teste acessa a rede: Gemini e YouTube são simulados,
// e os testes de CLI rodam com rede bloqueada (test/helpers/block-network.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseYouTubeUrl, YouTubeUrlError } from '../src/youtube-url.js';
import {
  ingestVideo, parseIngestResponse, buildIngestResult, buildIngestPrompt, checkEligibility, IngestError, unverifiedVideo
} from '../src/ingest.js';
import { createInteraction, videoProcessingMode } from '../src/gemini.js';
import { fetchVideoWithApiKey, isoDurationToSeconds, mapVideoResource } from '../src/video-metadata.js';
import { redactSecrets } from '../src/safe-error.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(ROOT, 'src', 'ingest-cli.js');
const BLOCK_NETWORK = pathToFileURL(path.join(ROOT, 'test', 'helpers', 'block-network.mjs')).href;
const ID = 'dQw4w9WgXcQ';
const FAKE_KEY = 'AIzaSyFAKE_KEY_FOR_TESTS_000000000000';

const publicVideo = {
  video_id: ID,
  title: 'Como funciona a criatividade',
  channel_title: 'Canal Teste',
  published_at: '2026-01-10T12:00:00Z',
  description: 'Descrição do canal.',
  duration_seconds: 600,
  privacy_status: 'public',
  url: `https://www.youtube.com/watch?v=${ID}`
};

const goodAnalysis = {
  summary: 'O vídeo explica o processo criativo em etapas.',
  concepts: [{ name: 'Incubação', explanation: 'Pausa que permite novas associações.' }],
  source_claims: [{ claim: 'A criatividade pode ser treinada.', timestamp: '01:20' }],
  ai_interpretations: [{ interpretation: 'Rotina parece mais importante que talento.', based_on: '01:20' }],
  creative_ideas: [{ title: 'Diário de ideias', hook: 'E se você anotasse 3 ideias por dia?', description: 'Série curta.' }],
  unverified: ['O estudo citado aos 03:10 não foi identificado.'],
  analysis_complete: true
};

// ---------- URLs ----------

test('aceita youtube.com/watch e youtu.be e normaliza a URL', () => {
  const variants = [
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?v=${ID}`,
    `http://m.youtube.com/watch?v=${ID}`,
    `www.youtube.com/watch?v=${ID}`,
    `  https://www.youtube.com/watch?v=${ID}&t=42s  `,
    `https://www.youtube.com/watch/?feature=share&v=${ID}`,
    `https://youtu.be/${ID}`,
    `https://youtu.be/${ID}?si=abc&t=10`,
    `youtu.be/${ID}`,
    `HTTPS://WWW.YOUTUBE.COM/watch?v=${ID}`
  ];
  for (const input of variants) {
    const parsed = parseYouTubeUrl(input);
    assert.equal(parsed.videoId, ID, input);
    assert.equal(parsed.url, `https://www.youtube.com/watch?v=${ID}`, input);
  }
});

test('ignora parâmetros de playlist, tempo e rastreamento, sem depender da playlist', () => {
  const parsed = parseYouTubeUrl(`https://www.youtube.com/watch?v=${ID}&list=PLabc&index=3&t=1m`);
  assert.equal(parsed.url, `https://www.youtube.com/watch?v=${ID}`);
  assert.deepEqual(parsed.ignoredParams, ['list', 'index', 't']);
});

test('rejeita URLs inválidas com códigos claros', () => {
  const cases = [
    ['', 'URL_MISSING'],
    [undefined, 'URL_MISSING'],
    ['não é url', 'URL_INVALID'],
    ['ftp://youtube.com/watch?v=dQw4w9WgXcQ', 'URL_INVALID'],
    ['javascript:alert(1)', 'URL_INVALID'],
    ['https://user:pass@youtube.com/watch?v=dQw4w9WgXcQ', 'URL_INVALID'],
    ['https://vimeo.com/123', 'URL_NOT_YOUTUBE'],
    ['https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ', 'URL_NOT_YOUTUBE'],
    ['https://evilyoutube.com/watch?v=dQw4w9WgXcQ', 'URL_NOT_YOUTUBE'],
    ['https://www.youtube.com/playlist?list=PLabc', 'URL_UNSUPPORTED'],
    ['https://www.youtube.com/shorts/dQw4w9WgXcQ', 'URL_UNSUPPORTED'],
    ['https://www.youtube.com/watch?list=PLabc', 'VIDEO_ID_MISSING'],
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&v=aaaaaaaaaaa', 'VIDEO_ID_AMBIGUOUS'],
    ['https://youtu.be/', 'VIDEO_ID_MISSING'],
    ['https://youtu.be/dQw4w9WgXcQ/extra', 'VIDEO_ID_MISSING'],
    ['https://www.youtube.com/watch?v=curto', 'VIDEO_ID_INVALID'],
    ['https://www.youtube.com/watch?v=dQw4w9WgXc!', 'VIDEO_ID_INVALID'],
    ['https://youtu.be/dQw4w9WgXcQQ', 'VIDEO_ID_INVALID']
  ];
  for (const [input, code] of cases) {
    assert.throws(() => parseYouTubeUrl(input), (e) => e instanceof YouTubeUrlError && e.code === code, `${input} → ${code}`);
  }
});

// ---------- Elegibilidade e metadados ----------

test('recusa vídeos não públicos, longos demais ou sem duração não confirmada', () => {
  for (const privacy of ['private', 'unlisted', 'unknown']) {
    assert.throws(() => checkEligibility({ ...publicVideo, privacy_status: privacy }, {}), { code: 'VIDEO_NOT_PUBLIC' });
  }
  assert.throws(() => checkEligibility({ ...publicVideo, duration_seconds: null }, {}), { code: 'DURATION_CONFIRMATION_REQUIRED' });
  assert.doesNotThrow(() => checkEligibility({ ...publicVideo, duration_seconds: null }, { durationConfirmed: true }));
  assert.throws(() => checkEligibility({ ...publicVideo, duration_seconds: 7200 }, { maxVideoSeconds: 3600 }), { code: 'VIDEO_TOO_LONG' });
  assert.doesNotThrow(() => checkEligibility(publicVideo, { maxVideoSeconds: 14400 }));
});

test('metadados por chave de API: chave no cabeçalho, nunca na URL', async () => {
  const calls = [];
  const fakeFetch = async (url, options) => {
    calls.push({ url, options });
    return new Response(JSON.stringify({ items: [{
      id: ID,
      snippet: { title: 'T', channelTitle: 'C', publishedAt: '2026-01-01T00:00:00Z', description: 'D' },
      contentDetails: { duration: 'PT1H2M3S' },
      status: { privacyStatus: 'public' }
    }] }), { status: 200 });
  };
  const video = await fetchVideoWithApiKey(ID, FAKE_KEY, { fetchImpl: fakeFetch });
  assert.equal(calls.length, 1);
  assert.ok(!calls[0].url.includes(FAKE_KEY));
  assert.equal(calls[0].options.headers['x-goog-api-key'], FAKE_KEY);
  assert.deepEqual(video, {
    video_id: ID, title: 'T', channel_title: 'C', published_at: '2026-01-01T00:00:00Z', added_at: null,
    description: 'D', duration_seconds: 3723, privacy_status: 'public', url: `https://www.youtube.com/watch?v=${ID}`
  });

  const empty = async () => new Response(JSON.stringify({ items: [] }), { status: 200 });
  await assert.rejects(fetchVideoWithApiKey(ID, FAKE_KEY, { fetchImpl: empty }), { code: 'VIDEO_NOT_FOUND' });
  const forbidden = async () => new Response(JSON.stringify({ error: { message: 'quota' } }), { status: 403 });
  await assert.rejects(fetchVideoWithApiKey(ID, FAKE_KEY, { fetchImpl: forbidden }), (e) => e.status === 403);
});

test('conversões de duração e mapeamento compartilhados com o fluxo da playlist', () => {
  assert.equal(isoDurationToSeconds('PT45S'), 45);
  assert.equal(isoDurationToSeconds('P0D'), null);
  assert.equal(mapVideoResource(ID, undefined).privacy_status, 'unknown');
  assert.equal(videoProcessingMode(120, 'auto'), 'static');
  assert.equal(videoProcessingMode(900, 'auto'), 'agentic');
  assert.equal(videoProcessingMode(null, 'auto'), 'agentic');
  assert.equal(videoProcessingMode(120, 'agentic'), 'agentic');
});

// ---------- Gemini (simulado) ----------

function geminiResponse(body, status = 200) {
  return async () => new Response(JSON.stringify(body), { status });
}

const geminiArgs = {
  apiKey: FAKE_KEY, model: 'gemini-3.5-flash-lite', videos: [publicVideo], prompt: 'p', systemInstruction: 's',
  maxOutputTokens: 1400, thinkingLevel: 'minimal', timeoutMs: 1000, logger: () => {}
};

test('Gemini: uma interação, store false, um vídeo e chave só no cabeçalho', async () => {
  let request;
  const fetchImpl = async (url, options) => {
    request = { url, options, body: JSON.parse(options.body) };
    return new Response(JSON.stringify({ status: 'completed', id: 'int-1', output_text: '{"summary":"x"}', usage: { total_input_tokens: 10 } }));
  };
  const result = await createInteraction({ ...geminiArgs, fetchImpl });
  assert.equal(request.body.store, false);
  assert.equal(request.body.input.filter((i) => i.type === 'video').length, 1);
  assert.equal(request.body.input[0].uri, publicVideo.url);
  assert.equal(request.options.headers['x-goog-api-key'], FAKE_KEY);
  assert.ok(!request.url.includes(FAKE_KEY));
  assert.equal(result.status, 'completed');
  assert.equal(result.usage.input_tokens, 10);
});

test('Gemini: erros HTTP, status incompleto e saída vazia são lançados', async () => {
  await assert.rejects(createInteraction({ ...geminiArgs, fetchImpl: geminiResponse({ error: { message: 'Limite' } }, 429) }), (e) => e.status === 429);
  await assert.rejects(createInteraction({ ...geminiArgs, fetchImpl: geminiResponse({}, 503) }), (e) => e.status === 503);
  await assert.rejects(createInteraction({ ...geminiArgs, fetchImpl: geminiResponse({ status: 'incomplete' }) }), /status: incomplete/);
  await assert.rejects(createInteraction({ ...geminiArgs, fetchImpl: geminiResponse({ status: 'completed' }) }), /não retornou texto/);
  await assert.rejects(createInteraction({ ...geminiArgs, apiKey: '' }), /GEMINI_API_KEY/);
  await assert.rejects(createInteraction({ ...geminiArgs, videos: Array(11).fill(publicVideo) }), /limite de 10/);
});

// ---------- Leitura do JSON do modelo ----------

test('lê JSON puro ou entre cercas de código e preserva as categorias', () => {
  const fenced = `Segue:\n\`\`\`json\n${JSON.stringify(goodAnalysis)}\n\`\`\``;
  for (const text of [JSON.stringify(goodAnalysis), fenced]) {
    const a = parseIngestResponse(text);
    assert.equal(a.summary, goodAnalysis.summary);
    assert.deepEqual(a.sourceClaims, [{ claim: 'A criatividade pode ser treinada.', timestamp: '01:20' }]);
    assert.deepEqual(a.interpretations, [{ interpretation: 'Rotina parece mais importante que talento.', based_on: '01:20' }]);
    assert.equal(a.ideas[0].title, 'Diário de ideias');
    assert.equal(a.analysisComplete, true);
    assert.deepEqual(a.warnings, []);
  }
});

test('registra campos ausentes ou inválidos como avisos', () => {
  const a = parseIngestResponse(JSON.stringify({
    summary: 'Resumo',
    concepts: 'não é lista',
    source_claims: [{ claim: '' }, 'Afirmação em texto', { claim: 'Com tempo', timestamp: 'null' }]
  }));
  assert.deepEqual(a.sourceClaims, [{ claim: 'Afirmação em texto', timestamp: null }, { claim: 'Com tempo', timestamp: null }]);
  assert.equal(a.analysisComplete, null);
  const joined = a.warnings.join('\n');
  assert.match(joined, /"concepts" não é uma lista/);
  assert.match(joined, /1 item\(ns\) inválido\(s\) em "source_claims"/);
  assert.match(joined, /"ai_interpretations" ausente/);
  assert.match(joined, /"creative_ideas" ausente/);
  assert.match(joined, /não informou se analisou o vídeo inteiro/);
});

test('recusa resposta sem JSON, JSON truncado ou análise vazia', () => {
  assert.throws(() => parseIngestResponse('Desculpe, não consegui.'), { code: 'ANALYSIS_NOT_JSON' });
  assert.throws(() => parseIngestResponse('{"summary": "cortado'), { code: 'ANALYSIS_NOT_JSON' });
  assert.throws(() => parseIngestResponse('[1,2]'), { code: 'ANALYSIS_NOT_JSON' });
  assert.throws(() => parseIngestResponse('{"summary":"","concepts":[]}'), { code: 'ANALYSIS_EMPTY' });
});

test('estrutura do resultado separa fatos, interpretações e ideias e registra o que não foi verificado', () => {
  const analysis = parseIngestResponse(JSON.stringify({ ...goodAnalysis, analysis_complete: false }));
  const result = buildIngestResult({
    video: { ...publicVideo, channel_title: null, description: '' },
    metadataSource: 'youtube_data_api_key',
    analysis,
    interaction: { status: 'completed', model: 'gemini-3.5-flash-lite', interactionId: 'int-1', usage: { input_tokens: 1 } },
    generatedAt: new Date('2026-11-16T00:00:00Z')
  });
  assert.deepEqual(Object.keys(result), [
    'schema_version', 'generated_at', 'video', 'summary', 'concepts', 'source_claims',
    'ai_interpretations', 'creative_ideas', 'verification', 'gemini'
  ]);
  assert.deepEqual(Object.keys(result.video), ['id', 'url', 'title', 'channel', 'published_at', 'duration_seconds', 'privacy_status']);
  assert.equal(result.video.id, ID);
  assert.equal(result.source_claims[0].claim, 'A criatividade pode ser treinada.');
  assert.equal(result.ai_interpretations[0].interpretation, 'Rotina parece mais importante que talento.');
  assert.equal(result.verification.analysis_complete_reported_by_model, false);
  assert.deepEqual(result.verification.unverified_by_model, ['O estudo citado aos 03:10 não foi identificado.']);
  assert.ok(result.verification.notes.includes('Canal não informado pela API.'));
  assert.ok(result.verification.notes.includes('O modelo informou que não analisou o vídeo inteiro.'));
  assert.ok(JSON.parse(JSON.stringify(result)));
});

test('prompt pede JSON e marca a descrição do canal como não verificada', () => {
  const prompt = buildIngestPrompt(publicVideo);
  assert.match(prompt, /SOMENTE um objeto JSON/);
  assert.match(prompt, /"source_claims"/);
  assert.match(prompt, /não verificada/);
  assert.ok(prompt.includes(publicVideo.url));
});

// ---------- Orquestração ----------

function fakeDeps({ video = publicVideo, text = JSON.stringify(goodAnalysis) } = {}) {
  const calls = { metadata: 0, analyze: 0, analyzeArgs: null };
  return {
    calls,
    deps: {
      getMetadata: async () => { calls.metadata += 1; return { video, source: 'youtube_data_api_key' }; },
      analyze: async (args) => {
        calls.analyze += 1;
        calls.analyzeArgs = args;
        return { text, status: 'completed', model: 'm', interactionId: 'i', usage: {} };
      }
    }
  };
}

test('dry-run só valida e planeja, sem chamar metadados nem Gemini', async () => {
  const { deps, calls } = fakeDeps();
  const plan = await ingestVideo(`https://youtu.be/${ID}?si=x`, { dryRun: true, deps });
  assert.equal(calls.metadata + calls.analyze, 0);
  assert.equal(plan.video_id, ID);
  assert.equal(plan.normalized_url, `https://www.youtube.com/watch?v=${ID}`);
  assert.equal(plan.external_calls, 0);
  assert.equal(plan.files_written, 0);
  assert.ok(plan.steps.length >= 4);
});

test('execução simulada: 1 consulta de metadados e 1 interação Gemini', async () => {
  const { deps, calls } = fakeDeps();
  const result = await ingestVideo(`https://www.youtube.com/watch?v=${ID}&list=PLx`, { deps, settings: { maxVideoSeconds: 14400 } });
  assert.equal(calls.metadata, 1);
  assert.equal(calls.analyze, 1);
  assert.equal(calls.analyzeArgs.processing, 'agentic');
  assert.equal(result.video.url, `https://www.youtube.com/watch?v=${ID}`);
  assert.equal(result.summary, goodAnalysis.summary);
});

test('vídeo privado ou URL inválida não chegam ao Gemini', async () => {
  const priv = fakeDeps({ video: { ...publicVideo, privacy_status: 'private' } });
  await assert.rejects(ingestVideo(`https://youtu.be/${ID}`, { deps: priv.deps }), (e) => e instanceof IngestError && e.code === 'VIDEO_NOT_PUBLIC');
  assert.equal(priv.calls.analyze, 0);

  const bad = fakeDeps();
  await assert.rejects(ingestVideo('https://exemplo.com', { deps: bad.deps }), { code: 'URL_NOT_YOUTUBE' });
  assert.equal(bad.calls.metadata + bad.calls.analyze, 0);
});

test('resposta inválida do Gemini gera erro em vez de resultado parcial', async () => {
  const { deps } = fakeDeps({ text: 'texto livre sem JSON' });
  await assert.rejects(ingestVideo(`https://youtu.be/${ID}`, { deps }), { code: 'ANALYSIS_NOT_JSON' });
});

test('mensagens de erro ocultam chaves e tokens', () => {
  const msg = redactSecrets(`falhou ${FAKE_KEY} ya29.abc-def ?key=segredo123&x=1`);
  assert.ok(!msg.includes(FAKE_KEY) && !msg.includes('ya29.abc') && !msg.includes('segredo123'));
});

// ---------- CLI (rede bloqueada, pasta temporária como diretório atual) ----------

function runCli(args, extraEnv = {}) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'creative-brain-ingest-'));
  const env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, GEMINI_API_KEY: FAKE_KEY, ...extraEnv };
  try {
    const r = spawnSync(process.execPath, ['--import', BLOCK_NETWORK, CLI, ...args], { cwd, env, encoding: 'utf8' });
    return { ...r, filesCreated: fs.readdirSync(cwd) };
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
}

function projectSnapshot() {
  return fs.readdirSync(ROOT, { recursive: true }).map(String).filter((p) => !p.startsWith('node_modules')).sort();
}

test('CLI --dry-run: mostra o plano, sem rede, sem arquivos e sem expor chaves', () => {
  const before = projectSnapshot();
  const r = runCli([`https://youtu.be/${ID}?t=5`, '--dry-run']);
  assert.equal(r.status, 0, r.stderr);
  const plan = JSON.parse(r.stdout);
  assert.equal(plan.video_id, ID);
  assert.equal(plan.configuration.GEMINI_API_KEY, 'configurada');
  assert.ok(!r.stdout.includes(FAKE_KEY) && !r.stderr.includes(FAKE_KEY));
  assert.match(r.stderr, /DRY RUN/);
  assert.deepEqual(r.filesCreated, []);
  assert.deepEqual(projectSnapshot(), before);
});

test('CLI: URL inválida e argumentos errados saem com código 2', () => {
  const invalid = runCli(['https://vimeo.com/1', '--dry-run']);
  assert.equal(invalid.status, 2);
  assert.match(invalid.stderr, /URL_NOT_YOUTUBE/);
  assert.equal(runCli(['--dry-run']).status, 2);
  assert.equal(runCli([`https://youtu.be/${ID}`, '--outro']).status, 2);
  assert.equal(runCli([`https://youtu.be/${ID}`, `https://youtu.be/${ID}`, '--dry-run']).status, 2);
});

// ---------- Modo simples (só GEMINI_API_KEY) ----------

const simpleAnalysis = { ...goodAnalysis, observed_title: 'Título visto no vídeo', observed_channel: 'null' };

test('modo simples: registro mínimo sem dados inventados', () => {
  const v = unverifiedVideo(parseYouTubeUrl(`https://youtu.be/${ID}`));
  assert.deepEqual(v, {
    video_id: ID, title: null, channel_title: null, published_at: null, added_at: null,
    description: '', duration_seconds: null, privacy_status: 'unverified', url: `https://www.youtube.com/watch?v=${ID}`
  });
});

test('modo simples: visibilidade não verificada é aceita, mas duração exige confirmação explícita', () => {
  const v = unverifiedVideo(parseYouTubeUrl(`https://youtu.be/${ID}`));
  assert.throws(
    () => checkEligibility(v, { maxVideoSeconds: 14400 }),
    (e) => e.code === 'DURATION_CONFIRMATION_REQUIRED' && /--confirmar-sem-duracao/.test(e.message) && /limite/.test(e.message)
  );
  assert.doesNotThrow(() => checkEligibility(v, { maxVideoSeconds: 14400, durationConfirmed: true }));
  // Vídeo explicitamente privado continua recusado mesmo com confirmação.
  assert.throws(() => checkEligibility({ ...publicVideo, privacy_status: 'private' }, { durationConfirmed: true }), { code: 'VIDEO_NOT_PUBLIC' });
});

test('modo simples: prompt não traz metadados e pede para não inventá-los', () => {
  const simple = buildIngestPrompt(unverifiedVideo(parseYouTubeUrl(`https://youtu.be/${ID}`)));
  assert.match(simple, /NÃO foram verificados/);
  assert.match(simple, /"observed_title"/);
  assert.match(simple, /Não invente título, canal, data ou duração/);
  assert.ok(!simple.includes('Título:'));
  const verified = buildIngestPrompt(publicVideo);
  assert.ok(!verified.includes('observed_title'));
  assert.ok(verified.includes(`Título: ${publicVideo.title}`));
});

function simpleDeps(text = JSON.stringify(simpleAnalysis)) {
  const calls = { metadata: 0, analyze: 0 };
  return {
    calls,
    deps: {
      getMetadata: async (parsed) => { calls.metadata += 1; return { video: unverifiedVideo(parsed), source: 'nenhuma (modo simples)' }; },
      analyze: async () => { calls.analyze += 1; return { text, status: 'completed', model: 'm', interactionId: 'i', usage: {} }; }
    }
  };
}

test('modo simples sem confirmação: não chama o Gemini', async () => {
  const { deps, calls } = simpleDeps();
  await assert.rejects(ingestVideo(`https://youtu.be/${ID}`, { deps, settings: { maxVideoSeconds: 14400 } }), { code: 'DURATION_CONFIRMATION_REQUIRED' });
  assert.equal(calls.analyze, 0);
});

test('modo simples com confirmação: 1 interação e resultado marcado como não verificado', async () => {
  const { deps, calls } = simpleDeps();
  const result = await ingestVideo(`https://youtu.be/${ID}`, { deps, settings: { maxVideoSeconds: 14400, durationConfirmed: true } });
  assert.equal(calls.analyze, 1);
  assert.equal(result.video.title, null);
  assert.equal(result.video.channel, null);
  assert.equal(result.video.duration_seconds, null);
  assert.equal(result.video.privacy_status, 'unverified');
  assert.equal(result.video.observed_title, 'Título visto no vídeo');
  assert.equal(result.video.observed_channel, null);
  assert.equal(result.verification.analysis_mode, 'simples');
  assert.equal(result.verification.metadata_verified, false);
  assert.equal(result.verification.visibility_verified, false);
  assert.equal(result.verification.duration_limit_applied, false);
  const notes = result.verification.notes.join('\n');
  assert.match(notes, /Modo simples: título, canal, data de publicação, duração e visibilidade não foram verificados/);
  assert.match(notes, /limite MAX_VIDEO_SECONDS_PER_RUN não foi aplicado/);
  assert.match(notes, /observed_title\/observed_channel foram lidos pelo modelo/);
  assert.equal(result.source_claims[0].claim, goodAnalysis.source_claims[0].claim);
});

test('modo verificado: resultado marca metadados verificados e limite aplicado', async () => {
  const { deps } = fakeDeps();
  const result = await ingestVideo(`https://youtu.be/${ID}`, { deps, settings: { maxVideoSeconds: 14400 } });
  assert.equal(result.verification.analysis_mode, 'verificado');
  assert.equal(result.verification.metadata_verified, true);
  assert.equal(result.verification.visibility_verified, true);
  assert.equal(result.verification.duration_limit_applied, true);
  assert.ok(!('observed_title' in result.video));
});

test('dry-run informa o modo e a confirmação exigida', async () => {
  const url = `https://youtu.be/${ID}`;
  const simple = await ingestVideo(url, { dryRun: true, settings: { mode: 'simples' } });
  assert.equal(simple.analysis_mode, 'simples');
  assert.match(simple.steps.join('\n'), /exigirá --confirmar-sem-duracao/);
  const confirmed = await ingestVideo(url, { dryRun: true, settings: { mode: 'simples', durationConfirmed: true } });
  assert.match(confirmed.steps.join('\n'), /confirmação --confirmar-sem-duracao recebida/);
  const verified = await ingestVideo(url, { dryRun: true, settings: { mode: 'verificado', metadataSource: 'youtube_data_api_key' } });
  assert.equal(verified.analysis_mode, 'verificado');
});

test('CLI: só GEMINI_API_KEY → modo simples; com YOUTUBE_API_KEY → modo verificado', () => {
  const simple = runCli([`https://youtu.be/${ID}`, '--dry-run']);
  assert.equal(simple.status, 0, simple.stderr);
  assert.equal(JSON.parse(simple.stdout).analysis_mode, 'simples');

  const verified = runCli([`https://youtu.be/${ID}`, '--dry-run'], { YOUTUBE_API_KEY: 'AIzaSyOUTRA_CHAVE_FALSA_00000000000000' });
  assert.equal(verified.status, 0, verified.stderr);
  assert.equal(JSON.parse(verified.stdout).analysis_mode, 'verificado');
  assert.ok(!verified.stdout.includes('OUTRA_CHAVE_FALSA'));
});

test('CLI modo simples sem --confirmar-sem-duracao: para antes do Gemini (rede bloqueada)', () => {
  const r = runCli([`https://youtu.be/${ID}`]);
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, /DURATION_CONFIRMATION_REQUIRED/);
  assert.match(r.stderr, /Modo simples/);
  assert.ok(!r.stderr.includes('REDE BLOQUEADA'));
  assert.equal(r.stdout, '');
  assert.deepEqual(r.filesCreated, []);
});
