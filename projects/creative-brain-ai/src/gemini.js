// Chamada única à Gemini Interactions API (HTTP REST), compartilhada pelo fluxo diário e pela ingestão por URL.
// Não importa config.js: as configurações chegam por parâmetro, o que permite testar com fetch simulado.

export const GEMINI_INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
export const MAX_VIDEOS_PER_INTERACTION = 10;

/** A documentação recomenda processamento estático para clipes curtos e agentic para vídeos longos. */
export function videoProcessingMode(durationSeconds, setting = 'auto') {
  if (setting !== 'auto') return setting;
  return Number(durationSeconds) > 0 && durationSeconds < 300 ? 'static' : 'agentic';
}

export function buildVideoInputs(videos, processingSetting) {
  return videos.map((video) => ({
    type: 'video',
    uri: video.url,
    processing: videoProcessingMode(video.duration_seconds, processingSetting)
  }));
}

export function extractOutputText(payload) {
  if (typeof payload?.output_text === 'string' && payload.output_text.trim()) return payload.output_text.trim();
  const parts = [];
  for (const step of payload?.steps ?? []) {
    if (step.type !== 'model_output') continue;
    for (const item of step.content ?? []) {
      if (item.type === 'text' && item.text) parts.push(item.text);
    }
  }
  return parts.join('\n').trim();
}

export function extractUsage(payload) {
  return {
    input_tokens: payload?.usage?.total_input_tokens ?? null,
    output_tokens: payload?.usage?.total_output_tokens ?? null,
    thought_tokens: payload?.usage?.total_thought_tokens ?? null,
    tool_use_tokens: payload?.usage?.total_tool_use_tokens ?? null
  };
}

/**
 * Envia uma interação ao Gemini e devolve { text, usage, model, interactionId, status }.
 * Lança erro (com .status em falhas HTTP) se a resposta não for concluída ou vier vazia.
 */
export async function createInteraction({
  apiKey,
  model,
  videos,
  processingSetting = 'auto',
  prompt,
  systemInstruction,
  temperature = 0.35,
  maxOutputTokens,
  thinkingLevel,
  timeoutMs,
  fetchImpl = globalThis.fetch,
  logger = console.error
}) {
  if (!apiKey) throw new Error('GEMINI_API_KEY não configurada. Confira o arquivo .env.');
  if (!videos?.length) throw new Error('Não há vídeos para analisar.');
  if (videos.length > MAX_VIDEOS_PER_INTERACTION) {
    throw new Error(`O lote excede o limite de ${MAX_VIDEOS_PER_INTERACTION} vídeos por interação.`);
  }

  const input = [...buildVideoInputs(videos, processingSetting), { type: 'text', text: prompt }];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(GEMINI_INTERACTIONS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        model,
        input,
        system_instruction: systemInstruction,
        store: false,
        generation_config: { temperature, max_output_tokens: maxOutputTokens, thinking_level: thinkingLevel }
      }),
      signal: controller.signal
    });

    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(body?.error?.message || `Gemini API respondeu HTTP ${response.status}.`);
      error.status = response.status;
      throw error;
    }

    if (body.status && body.status !== 'completed') {
      logger(`DIAGNÓSTICO GEMINI: ${JSON.stringify({
        status: body.status,
        completion_reason: body.completion_reason ?? null,
        incomplete_details: body.incomplete_details ?? null,
        incomplete_reason: body.incomplete_reason ?? null,
        error: body.error ?? null,
        id: body.id ?? null,
        usage: body.usage ?? null
      }, null, 2)}`);
      throw new Error(`A interação Gemini terminou com status: ${body.status}.`);
    }

    const text = extractOutputText(body);
    if (!text) throw new Error('O Gemini não retornou texto no resultado da interação.');

    return {
      text,
      usage: extractUsage(body),
      model: body.model || model,
      interactionId: body.id || null,
      status: body.status ?? null
    };
  } catch (error) {
    if (error.name === 'AbortError') throw new Error(`Tempo limite do Gemini excedido após ${Math.round(timeoutMs / 60000)} minutos.`);
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
