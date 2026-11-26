import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

export function saveReport(markdown, date = new Date()) {
  fs.mkdirSync(config.reportsDir, { recursive: true });
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(date);
  const file = path.join(config.reportsDir, `${day}.md`);
  const latest = path.join(config.reportsDir, 'latest.md');
  fs.writeFileSync(file, markdown, 'utf8');
  fs.writeFileSync(latest, markdown, 'utf8');
  return file;
}

export function buildNoVideosReport(date = new Date()) {
  return [
    '# Daily Insights AI — pílula diária',
    '',
    `Data: ${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeZone: 'America/Sao_Paulo' }).format(date)}`,
    '',
    'Nenhum vídeo público novo ou pendente foi encontrado na playlist hoje.',
    'Nenhuma chamada ao Gemini foi realizada.'
  ].join('\n');
}
