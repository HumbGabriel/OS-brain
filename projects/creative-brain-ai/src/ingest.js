// Ingestão de um vídeo individual do YouTube: validação, plano, prompt, leitura do JSON do Gemini e resultado final.
// Funções puras + orquestração com dependências injetadas (metadados e análise), para testes sem rede.
import { parseYouTubeUrl } from './youtube-url.js';
import { videoProcessingMode } from './gemini.js';

export const INGEST_SCHEMA_VERSION = 1;

export class IngestError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'IngestError';
    this.code = code;
  }
}

export const INGEST_SYSTEM_INSTRUCTION = `Você é o CREATIVE BRAIN AI, um assistente de estudo e criação de conteúdo.
Analise apenas o que está realmente disponível no vídeo fornecido. Não invente falas, números, estudos, nomes ou posições do criador.
Separe rigorosamente: (a) o que o vídeo afirma, (b) suas interpretações e (c) ideias criativas originais.
Quando algo não puder ser confirmado no vídeo, registre isso em "unverified" em vez de supor.
Responda em português brasileiro e devolva somente um objeto JSON válido, sem texto antes ou depois.`;

export const UNVERIFIED = 'unverified';
export const MODE_VERIFIED = 'verificado';
export const MODE_SIMPLE = 'simples';

/** Registro mínimo do modo simples: só o que veio da URL. Nada é presumido sobre o vídeo. */
export function unverifiedVideo(parsedUrl) {
  return {
    video_id: parsedUrl.videoId,
    title: null,
    channel_title: null,
    published_at: null,
    added_at: null,
    description: '',
    duration_seconds: null,
    privacy_status: UNVERIFIED,
    url: parsedUrl.url
  };
}

export function isSimpleMode(video) {
  return video.privacy_status === UNVERIFIED;
}

export function buildIngestPrompt(video) {
  const simple = isSimpleMode(video);
  const observed = simple
    ? `  "observed_title": "título exibido no próprio vídeo, ou null se não aparecer",
  "observed_channel": "canal/autor identificado no próprio vídeo, ou null se não aparecer",
`
    : '';
  const header = simple
    ? `VÍDEO (modo simples: título, canal, data, duração e visibilidade NÃO foram verificados pela YouTube Data API; não os presuma):
URL: ${video.url}`
    : `VÍDEO:
Título: ${video.title}
Canal: ${video.channel_title || 'Não informado'}
Publicado: ${video.published_at || 'Não informado'}
URL: ${video.url}${video.description ? `\nDescrição (fornecida pelo canal, não verificada): ${video.description.slice(0, 1200)}` : ''}`;

  return `Analise o vídeo abaixo e devolva SOMENTE um objeto JSON com exatamente estes campos:

{
${observed}  "summary": "resumo fiel em 2 a 4 frases",
  "concepts": [{ "name": "conceito", "explanation": "explicação curta" }],
  "source_claims": [{ "claim": "o que o vídeo afirma", "timestamp": "mm:ss ou null" }],
  "ai_interpretations": [{ "interpretation": "sua leitura", "based_on": "qual afirmação ou trecho sustenta" }],
  "creative_ideas": [{ "title": "título", "hook": "gancho", "description": "desenvolvimento em 1-2 frases" }],
  "unverified": ["o que não pôde ser confirmado (áudio inaudível, trecho não analisado, dado sem fonte etc.)"],
  "analysis_complete": true
}

REGRAS:
- "source_claims": apenas o que o vídeo diz ou mostra. Nada de inferências.
- "ai_interpretations": suas interpretações, sempre ligadas a uma afirmação ou trecho.
- "creative_ideas": ideias originais para o usuário; não copie títulos ou frases do criador.
- "analysis_complete": false se você não conseguiu analisar o vídeo inteiro.
- Limites: até 5 conceitos, 8 afirmações, 4 interpretações e 3 ideias. Textos curtos.
- Se o vídeo não puder ser compreendido, devolva listas vazias, explique em "unverified" e use "analysis_complete": false.${simple ? '\n- Não invente título, canal, data ou duração: use null quando não forem visíveis no vídeo.' : ''}

${header}`;
}

/** Plano mostrado no modo de simulação. Não acessa rede nem disco. */
export function buildIngestPlan(parsedUrl, settings = {}) {
  const simple = settings.mode === MODE_SIMPLE;
  const confirmationNote = settings.durationConfirmed
    ? 'confirmação --confirmar-sem-duracao recebida'
    : 'a análise real exigirá --confirmar-sem-duracao';
  return {
    mode: 'dry-run',
    analysis_mode: simple ? MODE_SIMPLE : MODE_VERIFIED,
    input_valid: true,
    video_id: parsedUrl.videoId,
    normalized_url: parsedUrl.url,
    ignored_url_params: parsedUrl.ignoredParams,
    steps: [
      simple
        ? '1. Modo simples: sem YouTube Data API. Título, canal, data, duração e visibilidade NÃO serão verificados.'
        : `1. Obter metadados de ${parsedUrl.videoId} pela YouTube Data API v3 (${settings.metadataSource}).`,
      simple
        ? `2. Duração desconhecida: o limite MAX_VIDEO_SECONDS_PER_RUN não poderá ser aplicado (${confirmationNote}).`
        : '2. Confirmar que o vídeo é público e que a duração está disponível e dentro do limite.',
      `3. Enviar 1 vídeo em 1 interação Gemini (${settings.model || 'modelo padrão'}, store: false, até ${settings.maxOutputTokens ?? '?'} tokens de saída).`,
      '4. Validar o JSON devolvido e montar o resultado estruturado.',
      '5. Exibir o JSON no terminal. Nada é gravado no Obsidian nesta versão.'
    ],
    configuration: settings.configuration ?? {},
    external_calls: 0,
    files_written: 0
  };
}

/** Recusa vídeos que o Gemini não aceita ou que excedem o limite de duração. */
export function checkEligibility(video, { maxVideoSeconds, durationConfirmed = false }) {
  // "unverified" = modo simples: a visibilidade não foi consultada; o próprio Gemini recusa vídeos não públicos.
  if (video.privacy_status !== 'public' && video.privacy_status !== UNVERIFIED) {
    throw new IngestError('VIDEO_NOT_PUBLIC', `Vídeo ignorado: a visibilidade é "${video.privacy_status}". A entrada de vídeo do Gemini aceita apenas vídeos públicos.`);
  }
  if (!(Number(video.duration_seconds) > 0)) {
    if (durationConfirmed) return;
    throw new IngestError('DURATION_CONFIRMATION_REQUIRED', 'Duração desconhecida: o limite MAX_VIDEO_SECONDS_PER_RUN não pode ser aplicado e um vídeo longo pode consumir muitos tokens. Nada foi enviado ao Gemini. Para analisar mesmo assim, repita o comando com --confirmar-sem-duracao.');
  }
  if (maxVideoSeconds && video.duration_seconds > maxVideoSeconds) {
    throw new IngestError('VIDEO_TOO_LONG', `Vídeo ignorado: ${Math.round(video.duration_seconds / 60)} min excede o limite de ${Math.round(maxVideoSeconds / 60)} min (MAX_VIDEO_SECONDS_PER_RUN).`);
  }
}

function extractJsonObject(text) {
  const fenced = String(text).match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : String(text);
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start < 0 || end <= start) throw new IngestError('ANALYSIS_NOT_JSON', 'A resposta do Gemini não contém um objeto JSON.');
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch (error) {
    throw new IngestError('ANALYSIS_NOT_JSON', `A resposta do Gemini não é um JSON válido (possivelmente truncada pelo limite de tokens): ${error.message}`);
  }
}

const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());

function normalizeList(raw, field, warnings, mapItem) {
  if (raw == null) { warnings.push(`Campo "${field}" ausente na resposta do modelo.`); return []; }
  if (!Array.isArray(raw)) { warnings.push(`Campo "${field}" não é uma lista e foi ignorado.`); return []; }
  const items = raw.map(mapItem).filter(Boolean);
  if (items.length < raw.length) warnings.push(`${raw.length - items.length} item(ns) inválido(s) em "${field}" foram descartados.`);
  return items;
}

/** Lê o texto do Gemini e devolve a análise normalizada + avisos. Lança erro se não houver conteúdo utilizável. */
export function parseIngestResponse(text) {
  const data = extractJsonObject(text);
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new IngestError('ANALYSIS_NOT_JSON', 'A resposta do Gemini não é um objeto JSON.');
  }
  const warnings = [];

  const summary = str(data.summary);
  if (!summary) warnings.push('Resumo ausente na resposta do modelo.');

  const concepts = normalizeList(data.concepts, 'concepts', warnings, (c) => {
    if (typeof c === 'string') return str(c) ? { name: str(c), explanation: '' } : null;
    return str(c?.name) ? { name: str(c.name), explanation: str(c.explanation) } : null;
  });
  const sourceClaims = normalizeList(data.source_claims, 'source_claims', warnings, (c) => {
    if (typeof c === 'string') return str(c) ? { claim: str(c), timestamp: null } : null;
    const ts = str(c?.timestamp);
    return str(c?.claim) ? { claim: str(c.claim), timestamp: ts && ts !== 'null' ? ts : null } : null;
  });
  const interpretations = normalizeList(data.ai_interpretations, 'ai_interpretations', warnings, (c) => {
    if (typeof c === 'string') return str(c) ? { interpretation: str(c), based_on: null } : null;
    return str(c?.interpretation) ? { interpretation: str(c.interpretation), based_on: str(c.based_on) || null } : null;
  });
  const ideas = normalizeList(data.creative_ideas, 'creative_ideas', warnings, (c) => {
    if (typeof c === 'string') return str(c) ? { title: str(c), hook: null, description: null } : null;
    return str(c?.title) ? { title: str(c.title), hook: str(c.hook) || null, description: str(c.description) || null } : null;
  });
  const unverified = Array.isArray(data.unverified) ? data.unverified.map(str).filter(Boolean) : [];
  const nullish = (v) => { const s = str(v); return s && s.toLowerCase() !== 'null' ? s : null; };
  const observedTitle = nullish(data.observed_title);
  const observedChannel = nullish(data.observed_channel);

  let analysisComplete = null;
  if (typeof data.analysis_complete === 'boolean') analysisComplete = data.analysis_complete;
  else warnings.push('O modelo não informou se analisou o vídeo inteiro; trate a análise como não confirmada.');

  if (!summary && !concepts.length && !sourceClaims.length && !interpretations.length && !ideas.length) {
    throw new IngestError('ANALYSIS_EMPTY', 'O Gemini devolveu uma análise vazia.');
  }

  return { summary, concepts, sourceClaims, interpretations, ideas, unverified, analysisComplete, observedTitle, observedChannel, warnings };
}

function metadataGaps(video) {
  if (isSimpleMode(video)) {
    return [
      'Modo simples: título, canal, data de publicação, duração e visibilidade não foram verificados pela YouTube Data API.',
      'Duração desconhecida: o limite MAX_VIDEO_SECONDS_PER_RUN não foi aplicado (análise confirmada pelo usuário).'
    ];
  }
  const gaps = [];
  if (!(Number(video.duration_seconds) > 0)) gaps.push('Duração não informada pela API: o limite MAX_VIDEO_SECONDS_PER_RUN não foi aplicado (análise confirmada pelo usuário).');
  if (!video.channel_title) gaps.push('Canal não informado pela API.');
  if (!video.published_at) gaps.push('Data de publicação não informada pela API.');
  if (!video.description) gaps.push('Descrição não disponível.');
  return gaps;
}

/** Monta o JSON final. Fatos do vídeo e interpretações da IA ficam em campos separados. */
export function buildIngestResult({ video, metadataSource, analysis, interaction, generatedAt = new Date() }) {
  const notes = [...metadataGaps(video), ...analysis.warnings];
  if (analysis.analysisComplete === false) notes.push('O modelo informou que não analisou o vídeo inteiro.');
  if (interaction.status !== 'completed') notes.push('A API não confirmou explicitamente a conclusão da interação (status ausente).');
  const simple = isSimpleMode(video);
  if (simple && (analysis.observedTitle || analysis.observedChannel)) {
    notes.push('observed_title/observed_channel foram lidos pelo modelo no próprio vídeo e não foram confirmados pela YouTube Data API.');
  }

  return {
    schema_version: INGEST_SCHEMA_VERSION,
    generated_at: generatedAt.toISOString(),
    video: {
      id: video.video_id,
      url: video.url,
      title: video.title,
      channel: video.channel_title,
      published_at: video.published_at,
      duration_seconds: video.duration_seconds,
      privacy_status: video.privacy_status,
      ...(simple ? { observed_title: analysis.observedTitle ?? null, observed_channel: analysis.observedChannel ?? null } : {})
    },
    summary: analysis.summary || null,
    concepts: analysis.concepts,
    source_claims: analysis.sourceClaims,
    ai_interpretations: analysis.interpretations,
    creative_ideas: analysis.ideas,
    verification: {
      analysis_mode: simple ? MODE_SIMPLE : MODE_VERIFIED,
      metadata_verified: !simple,
      visibility_verified: video.privacy_status === 'public',
      duration_limit_applied: Number(video.duration_seconds) > 0,
      metadata_source: metadataSource,
      interaction_status: interaction.status ?? null,
      analysis_complete_reported_by_model: analysis.analysisComplete,
      unverified_by_model: analysis.unverified,
      notes
    },
    gemini: {
      model: interaction.model,
      interaction_id: interaction.interactionId,
      usage: interaction.usage
    }
  };
}

/**
 * Orquestra a ingestão de um vídeo.
 * deps.getMetadata(parsedUrl) → { video, source }  (parsedUrl = { videoId, url, ignoredParams })
 * deps.analyze({ video, prompt, systemInstruction, processing }) → { text, usage, model, interactionId, status }
 */
export async function ingestVideo(url, { dryRun = false, settings = {}, deps = {}, log = () => {} } = {}) {
  const parsed = parseYouTubeUrl(url);
  if (dryRun) return buildIngestPlan(parsed, settings);

  const { video, source } = await deps.getMetadata(parsed);
  checkEligibility(video, { maxVideoSeconds: settings.maxVideoSeconds, durationConfirmed: settings.durationConfirmed });

  const processing = videoProcessingMode(video.duration_seconds, settings.processingSetting);
  const label = video.title ? `"${video.title}"` : video.url;
  const minutes = Number(video.duration_seconds) > 0 ? `${Math.round(video.duration_seconds / 60)} min` : 'duração desconhecida';
  log(`Enviando ${label} (${minutes}, processamento ${processing}) em uma única interação Gemini...`);
  const interaction = await deps.analyze({
    video,
    prompt: buildIngestPrompt(video),
    systemInstruction: INGEST_SYSTEM_INSTRUCTION,
    processing
  });

  const analysis = parseIngestResponse(interaction.text);
  return buildIngestResult({ video, metadataSource: source, analysis, interaction });
}
