import { config } from './config.js';
import { createInteraction } from './gemini.js';

const SYSTEM_INSTRUCTION = `Você é o DAILY INSIGHTS AI, um curador de conhecimento e parceiro de criação de conteúdo.
Analise apenas o conteúdo realmente disponível nos vídeos fornecidos. Não invente frases, dados, exemplos ou posições dos criadores. Diferencie claramente: (a) o que o vídeo afirma, (b) sua interpretação e (c) ideias originais sugeridas para o usuário.
Responda em português brasileiro, com profundidade prática, linguagem clara e sem encher linguiça. Cada insight deve citar o vídeo de origem por título e link. Quando não houver evidência suficiente, diga isso. Não tente resumir todos os minutos: priorize ideias úteis, surpreendentes, aplicáveis e que mereçam ser desenvolvidas em conteúdo original.`;

function buildPrompt(videos) {
  const rows = videos.map((video, index) => [
    `VÍDEO ${index + 1}`,
    `Título: ${video.title}`,
    `Canal: ${video.channel_title || 'Não informado'}`,
    `Publicado: ${video.published_at || 'Não informado'}`,
    `URL: ${video.url}`,
    video.description ? `Descrição: ${video.description.slice(0, 1200)}` : ''
  ].filter(Boolean).join('\n')).join('\n\n---\n\n');

  return `Analise os vídeos novos abaixo como um conjunto. Faça uma curadoria, não uma sinopse genérica.

ENTREGA OBRIGATÓRIA:
# A pílula do dia
Uma síntese curta do fio condutor dos conteúdos.

## 1. Os 3 a 5 insights mais poderosos
Para cada insight: ideia central; por que importa; aplicação prática; vídeo(s) de origem com link. Não force cinco se houver menos ideias realmente fortes.

## 2. Conexões entre os vídeos
Mostre convergências, complementaridades ou contradições. Se os vídeos não se conectarem, diga isso sem fabricar uma conexão.

## 3. Ideias originais para conteúdo
Crie três propostas. Para cada uma: gancho, tese central, desenvolvimento em 2-3 pontos e público a quem pode interessar. Não copie títulos ou formulações dos criadores.

## 4. Roteiro curto
Escreva um roteiro original de 45 a 60 segundos, com gancho, desenvolvimento e fechamento. Baseie-o nos insights do dia, sem apresentar opinião alheia como se fosse do usuário.

## 5. Pergunta de reflexão
Uma pergunta que ajude o usuário a formar pensamento próprio e acrescentar experiência pessoal.

REGRAS:
- Não invente nomes, números, estudos, citações ou recomendações que não estejam sustentados pelo conteúdo.
- Se um vídeo não puder ser compreendido, sinalize-o e não extraia conclusões dele.
- Dê prioridade a utilidade, originalidade e clareza, não à quantidade.
- Termine com uma sugestão prática de 10 minutos para transformar um insight em um rascunho de conteúdo.

VÍDEOS DO DIA (${videos.length}):
${rows}`;
}

export async function createDailyDigest(videos) {
  return createInteraction({
    apiKey: config.geminiApiKey(),
    model: config.geminiModel,
    videos,
    processingSetting: config.geminiVideoProcessing,
    prompt: buildPrompt(videos),
    systemInstruction: SYSTEM_INSTRUCTION,
    temperature: 0.35,
    maxOutputTokens: config.maxOutputTokens,
    thinkingLevel: config.geminiThinkingLevel,
    timeoutMs: config.geminiTimeoutMs
  });
}
