// Validação e normalização de URLs de vídeo do YouTube (sem rede).

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const WATCH_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com']);
const SHORT_HOSTS = new Set(['youtu.be', 'www.youtu.be']);

export class YouTubeUrlError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'YouTubeUrlError';
    this.code = code;
  }
}

/**
 * Aceita https://www.youtube.com/watch?v=ID (também youtube.com e m.youtube.com) e https://youtu.be/ID.
 * Retorna { videoId, url, ignoredParams }. A URL normalizada nunca carrega playlist, tempo ou rastreamento.
 */
export function parseYouTubeUrl(input) {
  const raw = String(input ?? '').trim();
  if (!raw) throw new YouTubeUrlError('URL_MISSING', 'Informe a URL de um vídeo do YouTube.');

  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
  let parsed;
  try {
    parsed = new URL(withScheme);
  } catch {
    throw new YouTubeUrlError('URL_INVALID', `URL inválida: ${raw}`);
  }
  if (!['https:', 'http:'].includes(parsed.protocol)) {
    throw new YouTubeUrlError('URL_INVALID', `Use uma URL http(s) do YouTube: ${raw}`);
  }
  if (parsed.username || parsed.password || (parsed.port && !['80', '443'].includes(parsed.port))) {
    throw new YouTubeUrlError('URL_INVALID', `URL do YouTube com formato inesperado: ${raw}`);
  }

  const host = parsed.hostname.toLowerCase();
  let videoId;
  const ignored = [];

  if (WATCH_HOSTS.has(host)) {
    if (parsed.pathname.replace(/\/+$/, '') !== '/watch') {
      throw new YouTubeUrlError('URL_UNSUPPORTED', `Formato não suportado: use youtube.com/watch?v=… ou youtu.be/…: ${raw}`);
    }
    const values = parsed.searchParams.getAll('v');
    if (!values.length) throw new YouTubeUrlError('VIDEO_ID_MISSING', `A URL não contém o parâmetro v= com o ID do vídeo: ${raw}`);
    if (new Set(values).size > 1) throw new YouTubeUrlError('VIDEO_ID_AMBIGUOUS', `A URL contém mais de um ID de vídeo: ${raw}`);
    videoId = values[0];
    for (const key of parsed.searchParams.keys()) if (key !== 'v' && !ignored.includes(key)) ignored.push(key);
  } else if (SHORT_HOSTS.has(host)) {
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length !== 1) throw new YouTubeUrlError('VIDEO_ID_MISSING', `A URL youtu.be não contém um ID de vídeo válido: ${raw}`);
    videoId = segments[0];
    for (const key of parsed.searchParams.keys()) if (!ignored.includes(key)) ignored.push(key);
  } else {
    throw new YouTubeUrlError('URL_NOT_YOUTUBE', `A URL não é do YouTube (aceitos: youtube.com/watch e youtu.be): ${raw}`);
  }

  if (!VIDEO_ID.test(videoId)) {
    throw new YouTubeUrlError('VIDEO_ID_INVALID', `ID de vídeo inválido "${videoId}": deve ter 11 caracteres (letras, números, - ou _).`);
  }

  return { videoId, url: `https://www.youtube.com/watch?v=${videoId}`, ignoredParams: ignored };
}
