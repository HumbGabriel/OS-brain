# OCTOPUS — Implementação local · publicação pendente

**Função:** camada de memória, organização e conexões semânticas sobre o cofre do Obsidian. Inclui inventário somente leitura, classificação de privacidade por caminho, MOCs e índice semântico com embeddings **locais**.

| Item | Estado |
|---|---|
| Implementação | ✅ local, fora deste repositório |
| Validação real | ✅ inventário, organização e índice em uso |
| Distribuição | — publicação pendente, após auditoria de privacidade |

**Interface para outros módulos** (prevista; consumida só em testes simulados da ponte):
- consulta somente leitura ao índice, apenas das notas classificadas como pessoais;
- o resultado são caminhos e títulos, usados só em notas locais;
- sem relevância suficiente, nenhuma conexão é sugerida.

**Vai ao modelo externo:** nada.
