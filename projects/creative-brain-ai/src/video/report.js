// Relatório em português, legível no terminal, a partir do resumo de probe.js.

export function formatDuration(seconds) {
  if (!(seconds > 0)) return 'não informada';
  const total = Math.round(seconds * 100) / 100;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = (total % 60).toFixed(2).padStart(5, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export function formatBytes(bytes) {
  if (!(bytes > 0)) return 'não informado';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) { value /= 1024; i += 1; }
  return `${value.toFixed(i === 0 ? 0 : 1).replace('.', ',')} ${units[i]}`;
}

export function formatBitRate(bps) {
  if (!(bps > 0)) return 'não informada';
  return bps >= 1_000_000
    ? `${(bps / 1_000_000).toFixed(2).replace('.', ',')} Mb/s`
    : `${Math.round(bps / 1000)} kb/s`;
}

const fmtFps = (fps) => (fps ? String(fps).replace('.', ',') : 'não informado');

export function formatProbeReport(info) {
  const v = info.video;
  const a = info.audio;
  const vertical = info.vertical_9_16;
  const ratioLabel = v.aspect_ratio_named && v.aspect_ratio_named !== v.aspect_ratio
    ? `${v.aspect_ratio_named} (${v.aspect_ratio})`
    : v.aspect_ratio;

  const lines = [
    'INSPEÇÃO TÉCNICA DO VÍDEO',
    '',
    `Arquivo:        ${info.file.name ?? '—'}`,
    `Tamanho:        ${formatBytes(info.file.size_bytes)}`,
    `Contêiner:      ${info.container ?? 'não informado'}`,
    `Duração:        ${formatDuration(info.duration_seconds)}`,
    '',
    'VÍDEO',
    `Resolução:      ${v.width}×${v.height}${v.rotation ? ` (gravado como ${v.coded_width}×${v.coded_height}, rotação ${v.rotation}°)` : ''}`,
    `Proporção:      ${ratioLabel}`,
    `Orientação:     ${v.orientation}`,
    `FPS:            ${fmtFps(v.fps)}${v.variable_frame_rate ? ' (variável)' : ''}`,
    `Codec:          ${v.codec ?? 'não informado'}${v.profile ? ` (${v.profile})` : ''}`,
    `Taxa de bits:   ${formatBitRate(v.bit_rate)}`,
    `HDR:            ${v.hdr ? 'sim' : 'não'}`,
    '',
    'ÁUDIO',
    a.present
      ? `Codec:          ${a.codec ?? 'não informado'} · ${a.channels ?? '?'} canal(is) · ${a.sample_rate ? `${a.sample_rate} Hz` : 'taxa não informada'} · ${formatBitRate(a.bit_rate)}`
      : 'Sem faixa de áudio.',
    '',
    `Taxa de bits total: ${formatBitRate(info.overall_bit_rate)}`,
    '',
    'FORMATO PARA REELS / TIKTOK / SHORTS (alvo 9:16, 1080×1920)',
    `${vertical.is_9_16 ? '✔' : '✖'} ${vertical.is_9_16 ? 'Já está em 9:16.' : 'Não está em 9:16.'}`,
    `→ ${vertical.adaptation.message}`
  ];

  if (info.notes.length) lines.push('', 'OBSERVAÇÕES', ...info.notes.map((n) => `- ${n}`));
  lines.push('', 'Somente leitura: nenhum arquivo foi criado, alterado ou movido.');
  return lines.join('\n');
}
