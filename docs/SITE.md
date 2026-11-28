# Site institucional (GitHub Pages) — plano de publicação

**Estado:** preparado localmente em `site/`, mais o workflow `.github/workflows/pages.yml`. Ainda não há commit, push nem publicação.

## Conteúdo

| Página | PT | EN |
|---|---|---|
| Início (ecossistema, princípios) | `site/index.html` | `site/en/index.html` |
| Política de Privacidade | `site/privacidade.html` | `site/en/privacy.html` |
| Termos de Serviço | `site/termos.html` | `site/en/terms.html` |
| Integração com o Google Calendar | `site/google-calendar.html` | `site/en/google-calendar.html` |

O site é estático, sem JavaScript, cookies, fontes externas ou análise. Não contém e-mail, caminhos locais, ids de agenda, ids de cliente OAuth nem dados pessoais. O contato é feito por GitHub Issues, e questões de segurança por `SECURITY.md`.

O workflow publica **só** a pasta `site/`. `docs/` e `projects/` não são publicados no Pages.

## Requisitos do Google para a Branding (documentação oficial, 28/11/2026)

**Página inicial:**
- precisa estar em um domínio verificado pelo desenvolvedor;
- precisa identificar o app e descrever o que ele faz (não pode ser só uma tela de login);
- precisa ser visível sem login e trazer um link para a política de privacidade;
- não pode redirecionar para outro domínio.

**Política de privacidade:**
- precisa ser uma página HTML no mesmo domínio, com URL diferente da página inicial;
- precisa dizer como os dados do Google são acessados, usados, armazenados e compartilhados, além de segurança e retenção;
- para uso com IA, precisa afirmar que os dados não são usados para treinar modelos generalizados (o texto do site atende).

**Domínios autorizados:** todos os domínios dos links precisam estar em “Domínios autorizados” e verificados no **Google Search Console** por um proprietário ou editor do projeto.

## O subdomínio gratuito do GitHub Pages serve?

- `github.io` está na **Public Suffix List** (seção “GitHub, Inc.”, conferida em 28/11/2026). Assim, `humbgabriel.github.io` é um domínio privado de topo: só você o controla, e o Google aceita “qualquer Top Private Domain verificado” como domínio autorizado.
- **Verificação:** use uma propriedade de **prefixo de URL** no Search Console, pelo método de **arquivo HTML** ou de **meta tag**. A verificação por DNS exige domínio próprio, então não se aplica.
- **Ponto de atenção:** a documentação não diz explicitamente que `*.github.io` é aceito na verificação de marca. Pela regra da Public Suffix List deve funcionar, mas a confirmação só vem na Console. Se for recusado, a alternativa paga seria um domínio próprio, o que fere a meta de R$ 0, então não está proposta.
- **Raiz do domínio:** o Google verifica o **domínio** `humbgabriel.github.io`. Um site de projeto fica em `https://humbgabriel.github.io/OS-brain/`. Se a Console exigir a propriedade da raiz (`https://humbgabriel.github.io/`), será preciso um repositório mínimo `HumbGabriel/humbgabriel.github.io` só com o arquivo de verificação e um `index.html` que aponte para o site.

## Plano de publicação (cada passo depende da sua aprovação)

1. **Revisar** a prévia local e os textos de privacidade e termos.
2. **Commit e push** de `site/`, `.github/workflows/pages.yml` e `docs/SITE.md` no `OS-brain`.
3. **No GitHub:** Settings › Pages › Source: **GitHub Actions**. Isso dispara o workflow, e o site passa a responder em `https://humbgabriel.github.io/OS-brain/`. O repositório é público, condição para Pages no plano gratuito.
4. **Search Console** (https://search.google.com/search-console): adicionar a propriedade de prefixo `https://humbgabriel.github.io/OS-brain/` e escolher o **arquivo HTML**. Eu coloco o arquivo `googleXXXX.html` em `site/` e publico com a sua aprovação; depois você clica em “Verificar”.
   - Se a Console do Google Cloud exigir a raiz do domínio, repetir com `https://humbgabriel.github.io/` usando o repositório mínimo descrito acima.
5. **Google Auth Platform › Branding** (sua ação, com a minha orientação):
   - **Página inicial do app:** `https://humbgabriel.github.io/OS-brain/`
   - **Política de privacidade:** `https://humbgabriel.github.io/OS-brain/privacidade.html` (ou a versão em inglês, `/en/privacy.html`)
   - **Termos de serviço:** `https://humbgabriel.github.io/OS-brain/termos.html`
   - **Domínio autorizado:** `humbgabriel.github.io`
   - Logotipo opcional. Se for enviado, ele passa pela verificação de marca; sem logotipo, o processo fica mais simples.
6. **Público › Publicar app** (de “Em teste” para “Em produção”), depois reconectar uma vez com `calendar connect-google`. A agenda e o histórico são mantidos.
7. **Conferir** a ausência da expiração semanal: depois de 8 dias, a sincronização automática deve continuar ativa.
