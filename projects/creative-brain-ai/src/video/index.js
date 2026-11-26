// VIDEO EDITOR AI — módulo independente do sistema de conhecimento (ingest/Obsidian).
// Inspeção (probe), linha do tempo, legendas ASS e renderização a partir do plano de edição.
export { resolveTool, findOnPath, runTool, VideoToolError } from './tools.js';
export { probeVideo, summarizeProbe, buildProbeArgs, parseRate, checkInputFile } from './probe.js';
export { formatProbeReport, formatDuration, formatBytes, formatBitRate } from './report.js';
export { buildSegments, totalDuration, mapTime, applyCorrections, remapWords, normText } from './timeline.js';
export { buildAss, chunkWords, assColor, assTime, escapeAss, displayWord } from './captions.js';
export { mapZooms, zoomExpression, buildFilterGraph, buildRenderArgs, prepareRender, renderProject } from './render.js';
export { snapToFrame, transitionDurations, splitByPauses } from './timeline.js';
export { detectSilences, parseSilenceLog, buildSilenceArgs } from './silence.js';
export { PLAN_DEFAULTS, parseKeepRanges, keepsFromPlan, keepsFromTranscript, nextVersion, buildPlan, formatPlanMarkdown, wordsIn } from './plan.js';
