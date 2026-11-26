// Posicionamento dentro das áreas seguras do Reels/TikTok/Shorts (1080×1920).
// Valores ESTIMADOS: conferir sobre capturas reais das plataformas antes de fixar como padrão definitivo.

export const SAFE_AREA = Object.freeze({
  width: 1080,
  height: 1920,
  left: 60,      // margem esquerda
  right: 920,    // a partir daqui ficam os botões (curtir, comentar, compartilhar)
  top: 260,      // cabeçalho do app
  bottom: 1480   // abaixo ficam nome, descrição e música
});

export function safeCenterX(area = SAFE_AREA) {
  return Math.round((area.left + area.right) / 2);
}

export function maxLineWidth(area = SAFE_AREA) {
  return area.right - area.left;
}

/** Altura aproximada do bloco de texto (linhas × tamanho × entrelinha). */
export function blockHeight(lines, size, lineHeight = 1.12) {
  return Math.round(lines * size * lineHeight);
}

/** Centro vertical do bloco, preso à área segura. */
export function placeBlock({ y, lines, size, area = SAFE_AREA }) {
  const half = Math.ceil(blockHeight(lines, size) / 2);
  const clamped = Math.min(Math.max(Math.round(y), area.top + half), area.bottom - half);
  return { x: safeCenterX(area), y: clamped };
}

/** Estimativa de largura (fase 1, sem medir a fonte): ~0,62 × tamanho por caractere em fontes pesadas. */
export function estimateWidth(text, size, factor = 0.62) {
  return Math.round(String(text).length * size * factor);
}

/** Reduz o tamanho até a linha mais longa caber na área segura. */
export function fitSize(lines, size, area = SAFE_AREA, factor = 0.62) {
  const longest = Math.max(...lines.map((l) => l.length));
  const limit = maxLineWidth(area);
  let s = size;
  while (s > 36 && estimateWidth('x'.repeat(longest), s, factor) > limit) s -= 2;
  return s;
}
