// npm run context:check [-- --brief legenda-post|roteiro|legendas-video|edicao]
// Valida a pasta context/ e, opcionalmente, mostra o bloco de contexto que os módulos criativos recebem.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContext, validateContext, buildCreativeBrief, latestAudience, contrastRatio, CONTEXT_DIR } from './index.js';

export function main(argv = process.argv.slice(2), { out = console.log, err = console.error, dir = CONTEXT_DIR } = {}) {
  const i = argv.indexOf('--brief');
  const purpose = i >= 0 ? argv[i + 1] : null;
  if (i >= 0 && !['legenda-post', 'roteiro', 'legendas-video', 'edicao'].includes(purpose ?? '')) {
    err('Uso: npm run context:check [-- --brief legenda-post|roteiro|legendas-video|edicao]');
    return 2;
  }
  let ctx;
  try { ctx = loadContext(dir); } catch (e) { err(`ERRO ao ler o contexto: ${e.message}`); return 1; }
  const errs = validateContext(ctx);
  const aud = latestAudience(ctx);
  const palette = ctx.proposals.find((p) => p.kind === 'palette-proposal');
  out([
    errs.length ? `CONTEXTO INVÁLIDO (${errs.length} problema(s))` : 'CONTEXTO VÁLIDO',
    ...errs.map((e) => `- ${e}`),
    `Identidade declarada em ${ctx.identity.declared_at} · Preferências aprovadas: ${ctx.preferences.entries.length} · Tensões abertas: ${ctx.preferences.tensions.filter((t) => t.status === 'aberta').length}`,
    aud ? `Audiência vigente: ${aud.platform} ${aud.recorded_at} (${aud.period.description}) · retratos no histórico: ${ctx.audience.length}` : 'Sem retrato de audiência.',
    palette ? `Paleta: ${palette.status} · off-white/preto ${contrastRatio('#F5F1E8', '#101114')}:1 · âmbar/preto ${contrastRatio('#D7A34A', '#101114')}:1` : ''
  ].filter(Boolean).join('\n'));
  if (purpose && !errs.length) out(`\n${buildCreativeBrief(ctx, { purpose })}`);
  return errs.length ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
