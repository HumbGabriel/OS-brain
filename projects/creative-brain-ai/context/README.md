# Creative Context Engine — contexto da marca pessoal

Contexto usado pelos módulos criativos (roteiros, legendas de post, legendas de vídeo, edição).
Cada informação tem **origem explícita**; nada aqui é inferido silenciosamente.

## Tipos de origem (`provenance`)

| Valor | Significado | Pode ser usado como fato? |
|---|---|---|
| `observado` | Métrica de plataforma (ex.: Instagram Insights), sempre com período e data | Sim, **somente para o período informado** |
| `declarado` | Informação dada pelo criador sobre si, sua marca ou sua comunidade | Sim, como **visão do criador** — nunca como estatística |
| `preferencia-aprovada` | Decisão aprovada pelo criador numa etapa anterior (com data e origem) | Sim, até ser revisada pelo criador |
| `proposta` | Sugestão criativa ainda não aprovada | **Não** — só pode ser testada/apresentada como proposta |

## Estrutura

```
context/
├── README.md                          ← este arquivo
├── examples/                          ← contexto FICTÍCIO, versionado (usado pelos testes e como modelo)
│   ├── creator/identity.json
│   ├── creator/preferences-history.json
│   ├── audience/instagram-2026-01-15.json
│   └── proposals/palette-2026-01-15.json
├── creator/                           ← SEU contexto real (fora do Git)
│   ├── identity.json                  ← posicionamento, princípio, direção editorial e de edição, identidade visual (declarado)
│   └── preferences-history.json       ← preferências aprovadas antes + tensões a resolver (nunca sobrescritas)
├── audience/                          ← retratos DATADOS de audiência (fora do Git)
│   └── instagram-AAAA-MM-DD.json
└── proposals/                         ← propostas pendentes, ex.: paleta (fora do Git)
    └── palette-AAAA-MM-DD.json
```

### Primeiro uso

O contexto real é privado: `creator/`, `audience/` e `proposals/` ficam fora do Git. Para começar, copie os exemplos e edite com os seus dados:

```powershell
Copy-Item context\examples\creator\*   context\creator\
Copy-Item context\examples\proposals\* context\proposals\
npm run context:check
```

Retratos de audiência só devem ser criados com dados reais e datados da sua plataforma. Os testes (`npm test`) usam apenas `context/examples/` e nunca leem o seu contexto real.

## Regras

1. **Retratos de audiência são imutáveis e datados.** Dados novos = arquivo novo com outra data; o mais recente é o vigente, os antigos ficam como histórico.
2. **Nada é sobrescrito em silêncio.** Mudança de preferência → nova entrada em `preferences-history.json` com `supersedes` apontando a anterior. Conflitos ficam em `tensions` até o criador decidir.
3. **Propostas não viram regra sozinhas.** Só mudam para `aprovada` por decisão explícita do criador (com data).
4. **Sem inferências demográficas.** Não presumir renda, escolaridade, comportamento ou linguagem a partir de localização, gênero ou idade.
5. Validação: `npm run context:check`.
