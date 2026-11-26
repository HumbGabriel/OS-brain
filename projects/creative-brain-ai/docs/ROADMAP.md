# Roadmap

> Direction, not promises. Items move when they are done and tested. · Direção, não promessas.

## v0.3 — Foundation for contributors

- [ ] CI on GitHub Actions: `npm test` on Windows and Ubuntu (FFmpeg installed in the runner)
- [ ] Verify the full video workflow end-to-end on Linux before declaring support
- [ ] `video:workcopy` command to create the 1080×1920 SDR working copy (today a manual FFmpeg step), including HDR → SDR tone mapping
- [ ] Ship an OFL font recommendation and a free-font preset that renders identically on every OS
- [ ] Resolve the 5 moderate `npm audit` advisories without breaking changes

## v0.4 — Connect the brain

- [ ] Wire the Obsidian writer to `npm run ingest` (opt-in `--save` flag), using the existing templates
- [ ] Let `video:plan` and `video:captions` read the Creative Context brief directly (approved preferences only)
- [ ] Notes for published videos (`06 - Publicados`) generated from the final edit plan

## v0.5 — Portability and lighter dependencies

- [ ] Replace `googleapis` with two direct REST calls (smaller install, fewer transitive advisories)
- [ ] Cross-platform scheduling (cron / launchd) in addition to Hermes on Windows
- [ ] macOS testing

## Exploration

- [ ] RVM person matte as an **optional** step: captions behind the subject. Requires explicit approval and a separate GPL-3.0 review.
- [ ] Automatic B-roll suggestions from the transcript
- [ ] Evaluate extracting VIDEO EDITOR AI as a standalone package. Criteria: it works on macOS and Linux, has its own configuration and has users who want only the editor.

---

**PT:**
- **v0.3:** CI (Windows e Ubuntu), validação do vídeo no Linux, comando para a cópia de trabalho, preset com fonte livre, `npm audit` sem quebras.
- **v0.4:** ligar o Obsidian ao `ingest`, contexto criativo lido pelo editor, notas de vídeos publicados.
- **v0.5:** trocar o `googleapis` por REST direto, agendamento multiplataforma, testes no macOS.
- **Exploração:**
  - RVM opcional, só com aprovação.
  - Sugestão de B-roll.
  - Avaliar separar o editor de vídeo quando os critérios forem atendidos.
