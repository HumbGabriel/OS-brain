// Metadados de vídeos pela YouTube Data API v3 (endpoint oficial videos.list).
// Sem dependência de config.js nem de googleapis, para poder ser testado sem rede e sem npm install.

export const YOUTUBE_VIDEOS_URL = 'https://www.googleapis.com/youtube/v3/videos';
const VIDEO_PARTS = 'snippet,contentDetails,status';

export function isoDurationToSeconds(value = '') {
  const match = String(value ?? '').match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return null;
  return (Number(match[1] || 0) * 3600) + (Number(match[2] || 0) * 60) + Number(match[3] || 0);
}

/** Converte um recurso "video" da Data API no formato usado pelo projeto. */
export function mapVideoResource(videoId, detail, { fallbackTitle = 'Vídeo sem título', addedAt = null } = {}) {
  return {
    video_id: videoId,
    title: detail?.snippet?.title ?? fallbackTitle,
    channel_title: detail?.snippet?.channelTitle ?? null,
    published_at: detail?.snippet?.publishedAt ?? null,
    added_at: addedAt,
    description: detail?.snippet?.description ?? '',
    duration_seconds: isoDurationToSeconds(detail?.contentDetails?.duration),
    privacy_status: detail?.status?.privacyStatus ?? 'unknown',
    url: `https://www.youtube.com/watch?v=${videoId}`
  };
}

function notFound(videoId) {
  const error = new Error(`Vídeo ${videoId} não encontrado ou indisponível na YouTube Data API (removido, privado ou ID incorreto).`);
  error.code = 'VIDEO_NOT_FOUND';
  return error;
}

/** Metadados com chave de API simples (vídeos públicos). A chave vai no cabeçalho, nunca na URL. */
export async function fetchVideoWithApiKey(videoId, apiKey, { fetchImpl = globalThis.fetch } = {}) {
  if (!apiKey) throw new Error('YOUTUBE_API_KEY não configurada.');
  const url = `${YOUTUBE_VIDEOS_URL}?part=${encodeURIComponent(VIDEO_PARTS)}&id=${encodeURIComponent(videoId)}`;
  const response = await fetchImpl(url, { headers: { 'x-goog-api-key': apiKey, Accept: 'application/json' } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body?.error?.message || `YouTube Data API respondeu HTTP ${response.status}.`);
    error.status = response.status;
    throw error;
  }
  const detail = (body.items ?? []).find((item) => item.id === videoId);
  if (!detail) throw notFound(videoId);
  return mapVideoResource(videoId, detail);
}

/** Metadados com o cliente OAuth do googleapis já existente no projeto (youtube.js). */
export async function fetchVideoWithClient(videoId, youtube) {
  const response = await youtube.videos.list({ part: VIDEO_PARTS.split(','), id: [videoId] });
  const detail = (response.data.items ?? []).find((item) => item.id === videoId);
  if (!detail) throw notFound(videoId);
  return mapVideoResource(videoId, detail);
}
