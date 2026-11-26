import fs from 'node:fs';
import { config } from './config.js';
import { mapVideoResource } from './video-metadata.js';

export async function getYouTubeClient() {
  if (!fs.existsSync(config.oauthClientFile)) {
    throw new Error(`Credencial OAuth não encontrada em ${config.oauthClientFile}. Configure o Google Cloud e salve o JSON nesse caminho.`);
  }
  if (!fs.existsSync(config.oauthTokenFile)) {
    throw new Error('Conta do YouTube ainda não autorizada. Execute: npm run auth:youtube');
  }
  const { google } = await import('googleapis'); // carregado só quando o OAuth é usado
  const raw = JSON.parse(fs.readFileSync(config.oauthClientFile, 'utf8'));
  const creds = raw.installed || raw.web;
  const oauth2 = new google.auth.OAuth2(creds.client_id, creds.client_secret);
  oauth2.setCredentials(JSON.parse(fs.readFileSync(config.oauthTokenFile, 'utf8')));
  oauth2.on('tokens', (tokens) => {
    if (!Object.keys(tokens).length) return;
    const current = JSON.parse(fs.readFileSync(config.oauthTokenFile, 'utf8'));
    fs.writeFileSync(config.oauthTokenFile, JSON.stringify({ ...current, ...tokens }, null, 2), { mode: 0o600 });
  });
  return google.youtube({ version: 'v3', auth: oauth2 });
}

export async function fetchPlaylistVideos(youtube) {
  const playlistId = config.playlistId();
  const items = [];
  let pageToken;
  let pageCount = 0;
  do {
    const response = await youtube.playlistItems.list({
      part: ['snippet', 'contentDetails'],
      playlistId,
      maxResults: 50,
      pageToken
    });
    for (const item of response.data.items ?? []) {
      const videoId = item.contentDetails?.videoId;
      if (!videoId) continue;
      items.push({
        videoId,
        addedAt: item.snippet?.publishedAt ?? null,
        fallbackTitle: item.snippet?.title ?? 'Vídeo sem título'
      });
    }
    pageToken = response.data.nextPageToken;
    pageCount += 1;
  } while (pageToken && pageCount < 4); // Limite defensivo: até 200 itens por execução.

  const unique = [...new Map(items.map((item) => [item.videoId, item])).values()];
  const details = new Map();
  for (let i = 0; i < unique.length; i += 50) {
    const batch = unique.slice(i, i + 50).map((item) => item.videoId);
    const response = await youtube.videos.list({ part: ['snippet', 'contentDetails', 'status'], id: batch });
    for (const video of response.data.items ?? []) details.set(video.id, video);
  }

  return unique.map((item) => {
    const detail = details.get(item.videoId);
    return mapVideoResource(item.videoId, detail, { fallbackTitle: item.fallbackTitle, addedAt: item.addedAt });
  }).sort((a, b) => (b.added_at ?? '').localeCompare(a.added_at ?? ''));
}
