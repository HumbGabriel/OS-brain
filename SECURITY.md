# Security Policy · Política de segurança

## Reporting a vulnerability · Reportar uma vulnerabilidade

**EN** — Please **do not open a public issue**. Use GitHub's private vulnerability reporting on this repository ("Security" tab → "Report a vulnerability"). Say which project is affected (for example `projects/creative-brain-ai`) and include steps to reproduce.

**PT** — **Não abra issue pública.** Use o reporte privado de vulnerabilidades do GitHub neste repositório (aba "Security" → "Report a vulnerability"), informando o projeto afetado (ex.: `projects/creative-brain-ai`) e os passos para reproduzir.

## Ecosystem-wide rules · Regras do ecossistema

- No secrets, credentials, tokens, personal data, private media or audience data are ever committed. The root `.gitignore` blocks them in every folder, and each project adds its own rules.
- Every project's tests run offline, without paid APIs.
- External programs are executed without a shell.

Project-specific details: [projects/creative-brain-ai/SECURITY.md](projects/creative-brain-ai/SECURITY.md).

## If a key leaks · Se uma chave vazar

Revoke or rotate it first. Deleting the file in a later commit does not remove it from Git history. · Revogue ou gire a chave primeiro; apagar o arquivo num commit novo não a remove do histórico.
