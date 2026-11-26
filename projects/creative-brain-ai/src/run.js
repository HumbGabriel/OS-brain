import fs from 'node:fs';
import path from 'node:path';
import 'dotenv/config';
import { config } from './config.js';
import { hasAnyVideos, getKnownVideoIds, insertVideo, refreshVideoMetadata, getPendingVideos, markProcessed, markSkipped, closeDb } from './db.js';
import { getYouTubeClient, fetchPlaylistVideos } from './youtube.js';
import { createDailyDigest } from './analyze.js';
import { saveReport } from './report.js';
import { safeErrorMessage } from './safe-error.js';

const dryRun = process.argv.includes('--dry-run');

function log(message) {
  fs.mkdirSync(config.logsDir, { recursive: true });
  const line = `[${new Date().toISOString()}] ${message}\n`;
  fs.appendFileSync(path.join(config.logsDir, 'daily-insights.log'), line, 'utf8');
  console.log(message);
}

async function main() {
  try {
    const youtube = await getYouTubeClient();
    const allVideos = await fetchPlaylistVideos(youtube);

    if (dryRun) {
      const publicVideos = allVideos.filter((video) => video.privacy_status === 'public');
      const restrictedVideos = allVideos.filter((video) => video.privacy_status !== 'public');
      console.log(`Playlist consultada: ${allVideos.length} vídeo(s).`);
      console.log(`Vídeos públicos que Gemini pode analisar: ${publicVideos.length}.`);
      console.log(`Vídeos privados/não listados/indisponíveis ou sem visibilidade confirmada: ${restrictedVideos.length}.`);
      console.log('\nVídeos mais recentes:');
      for (const video of allVideos.slice(0, 15)) {
        console.log(`- [${video.privacy_status}] ${video.title} — ${video.url}`);
      }
      console.log('\nDRY RUN: banco de dados não foi alterado e nenhuma chamada Gemini foi feita.');
      return;
    }

    const initialized = hasAnyVideos();
    const known = getKnownVideoIds();
    const currentById = new Map(allVideos.map((video) => [video.video_id, video]));
    for (const videoId of known) {
      const current = currentById.get(videoId);
      if (current) refreshVideoMetadata(current);
    }
    const newVideos = allVideos.filter((video) => !known.has(video.video_id));
    const now = new Date().toISOString();

    if (!initialized) {
      // Primeira execução: usa até 3 vídeos públicos recentes para um backfill controlado.
      const publicNew = newVideos.filter((video) => video.privacy_status === 'public');
      const selectedIds = new Set(publicNew.slice(0, config.initialBackfillCount).map((video) => video.video_id));
      for (const video of newVideos) {
        const isPublic = video.privacy_status === 'public';
        const selected = isPublic && selectedIds.has(video.video_id);
        insertVideo({ ...video, status: selected ? 'pending' : 'skipped', first_seen_at: now });
        if (!selected) {
          const reason = isPublic
            ? 'Ignorado no primeiro carregamento para limitar custos; vídeos mais antigos não entram no backfill inicial.'
            : 'Gemini aceita apenas vídeos públicos do YouTube; visibilidade não pública ou não confirmada.';
          markSkipped(video.video_id, reason);
        }
      }
      log(`Primeiro carregamento: ${selectedIds.size} vídeo(s) público(s) selecionado(s) para o piloto; ${newVideos.length - selectedIds.size} ignorado(s).`);
    } else {
      let selected = 0;
      for (const video of newVideos) {
        if (video.privacy_status !== 'public') {
          insertVideo({ ...video, status: 'skipped', first_seen_at: now });
          markSkipped(video.video_id, 'Gemini aceita apenas vídeos públicos do YouTube; visibilidade não pública ou não confirmada.');
          continue;
        }
        if (selected >= config.maxNewVideos) break;
        insertVideo({ ...video, status: 'pending', first_seen_at: now });
        selected += 1;
      }
      if (newVideos.length) log(`${selected} vídeo(s) público(s) novo(s) enfileirado(s); demais vídeos públicos permanecem para execuções futuras.`);
    }

    const pendingRows = getPendingVideos(config.maxNewVideos);
    const pendingVideos = [];
    let plannedSeconds = 0;
    for (const row of pendingRows) {
      if (row.privacy_status !== 'public') continue;
      const seconds = Number(row.duration_seconds || 0);
      if (seconds > 0 && plannedSeconds + seconds > config.maxVideoSecondsPerRun) continue;
      if (seconds <= 0) log(`Duração não confirmada para '${row.title}'; vídeo mantido pendente por segurança.`);
      if (seconds <= 0) continue;
      pendingVideos.push({
        video_id: row.video_id,
        title: row.title,
        channel_title: row.channel_title,
        published_at: row.published_at,
        added_at: row.added_at,
        description: row.description,
        duration_seconds: seconds,
        url: row.url
      });
      plannedSeconds += seconds;
    }

    if (!pendingVideos.length) {
      const publicQueued = pendingRows.filter((row) => row.privacy_status === 'public');
      const message = publicQueued.length
        ? `Há ${publicQueued.length} vídeo(s) público(s) pendente(s), mas a duração excede o limite desta execução (${Math.round(config.maxVideoSecondsPerRun / 3600 * 10) / 10} h). Nada foi marcado como processado; o sistema tentará novamente no próximo horário.`
        : 'Nenhum vídeo público novo ou pendente foi encontrado na playlist hoje.';
      const report = `# Daily Insights AI — pílula diária\n\nData: ${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeZone: 'America/Sao_Paulo' }).format(new Date())}\n\n${message}\n\nNenhuma chamada ao Gemini foi realizada.`;
      const file = saveReport(report);
      log(`${message} Relatório: ${path.relative(process.cwd(), file)}.`);
      return;
    }

    log(`Enviando ${pendingVideos.length} vídeo(s) público(s) em uma única interação Gemini (${config.geminiModel}; processamento ${config.geminiVideoProcessing}; duração acumulada ${Math.round(plannedSeconds / 60)} min).`);
    const { text, usage, model } = await createDailyDigest(pendingVideos);
    for (const video of pendingVideos) markProcessed(video.video_id, usage);

    const usageLine = [
      `Modelo: ${model}`,
      `vídeos: ${pendingVideos.length}`,
      `duração analisada: ${Math.round(plannedSeconds / 60)} min`,
      usage.input_tokens != null ? `tokens entrada: ${usage.input_tokens}` : null,
      usage.output_tokens != null ? `tokens saída: ${usage.output_tokens}` : null,
      usage.thought_tokens != null ? `tokens de pensamento: ${usage.thought_tokens}` : null,
      usage.tool_use_tokens != null ? `tokens de ferramentas/mídia: ${usage.tool_use_tokens}` : null
    ].filter(Boolean).join(' · ');
    const file = saveReport(`# DAILY INSIGHTS AI — Pílula do dia\n\n${text}\n\n---\n\n_Execução: ${pendingVideos.length} vídeo(s), uma interação Gemini. ${usageLine}._`);
    log(`Relatório salvo em ${path.relative(process.cwd(), file)}. ${usageLine}.`);
  } catch (error) {
    const safeMessage = safeErrorMessage(error);
    log(`ERRO: ${safeMessage}`);
    process.exitCode = 1;
  } finally {
    closeDb();
  }
}

main();
