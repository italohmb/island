# Island — Plano de desenvolvimento SDD (Spec Kit)

Este arquivo tem duas partes:

1. **Contexto e decisões**: o porquê das escolhas. Não é para colar no Spec Kit.
2. **Comandos**: o texto exato para rodar no Orca, na ordem.

---

## Parte 1 — Contexto e decisões

### Stack
- **Next.js (App Router) + TypeScript + Tailwind CSS**, hospedado na **Vercel Hobby**.
  - O Next.js é mantido pela própria Vercel. Deploy, cache estático, `next/image` e `next/font` funcionam sem configuração extra.
  - O roadmap tem newsletter (precisa de endpoint seguro) e player de áudio (interatividade). O Next.js entrega páginas 100% estáticas no MVP e permite adicionar rotas de API depois, sem trocar de framework. Por isso ele foi escolhido em vez do Astro.
- **i18n:** `next-intl` (ativo, releases frequentes).
- **Conteúdo MDX:** loader próprio e pequeno: `gray-matter` (frontmatter) + `zod` (validação no build) + `next-mdx-remote/rsc` (renderização). É o mesmo modelo do Portfolio Blog Starter da Vercel.
  - **Não usar Contentlayer:** foi descontinuado.
  - **Não usar Velite:** em dez/2026 ela estava na versão 0.x, tinha um único mantenedor e o último release foi em jun/2026.
  - **Content Collections** foi a alternativa considerada. É ativa, mas também tem um único mantenedor.
  - O loader próprio tem cerca de 50 linhas e só depende de bibliotecas muito usadas. Se o renderizador morrer, troca-se só ele (por exemplo, por `@next/mdx`).

### Decisões já tomadas
| Tema | Decisão |
|---|---|
| Idioma padrão | **PT**, porque é o idioma original. A raiz `/` vai para `/pt`, ou para o idioma salvo se o visitante já escolheu um. Sem detecção por `Accept-Language`. |
| Tema | **Dois estados: claro e escuro.** Na primeira visita segue o sistema operacional. Um botão alterna; a escolha fica salva. Sem flash ao carregar. |
| Home | A Spec 001 entrega a Home sem lista de posts. A lista de posts recentes entra na Spec 002. |
| Paridade PT/EN | **Todo conteúdo PT tem equivalente EN** (posts, CV, textos de UI). Se faltar o EN, **o build falha**. Não existe post só em PT, então não há página de fallback. Até a Spec 003, o EN é escrito à mão. |
| Branching | Branches de feature → PR → `main`. A Vercel gera uma URL de preview por PR. `main` = produção. |
| Versionamento | O arquivo `VERSION` (SemVer) e o `CHANGELOG.md` (Keep a Changelog) são atualizados a cada release. |
| Comandos Spec Kit | Formato com hífen: `/speckit-specify` etc. |

### Tradução PT → EN (Spec 003)
- **Fonte única:** escrever apenas em PT (posts `pt.mdx`, CV `cv/pt.json`, perfil `profile/pt.json`, Sobre `about/pt.json`, UI `messages/pt.json`).
- **Nunca traduzir em runtime nem durante o build da Vercel.** Isso gastaria tokens a cada deploy e impediria editar o inglês à mão.
- **Tradutor: Claude, pela assinatura que já pago (Claude Code), não pela API.**
  - A assinatura (Pro/Max) cobre o Claude Code, mas **não** cobre chamadas à API com `ANTHROPIC_API_KEY`, que são cobradas à parte. Por isso a tradução roda **dentro do Claude Code** (local, no Orca), e não num script que chama a API.
  - O prompt de tradução fica **versionado no repositório** como skill do projeto: `.agents/skills/translate-pt-en/SKILL.md` (`.claude/skills` é symlink para `.agents/skills`). Ela é invocada com `/translate-pt-en`. Regras de tom, glossário e o que não traduzir ficam ali, revisáveis por PR.
- **Divisão de trabalho: script determinístico + LLM só para o texto.**
  - `npm run translate:status` (script, sem LLM): compara o hash de cada arquivo PT com o `sourceHash` do EN e lista o que falta: `missing`, `stale` (PT mudou), `ok` ou `orphan` (EN sem PT). Arquivo `reviewed` com hash igual nunca aparece como pendente.
  - `/translate-pt-en` (Claude Code): lê a lista, traduz só os pendentes seguindo a skill, grava o EN com `translationStatus: "auto"` e roda `npm run translate:stamp` (script) para gravar o `sourceHash`. O hash é calculado pelo script, nunca pelo LLM.
  - `translate:stamp` valida o EN antes de gravar o hash (schema, MDX, paridade e preservação de código, comandos, URLs, componentes e estrutura JSON); se falhar, o item continua pendente. `-- --reviewed <arquivo>` marca como revisado (só se estiver `ok`).
  - Os metadados (`sourceHash` e `translationStatus`: `auto` | `reviewed`) ficam no frontmatter do post EN e, nos JSON, num arquivo ao lado (`en.meta.json`), um por arquivo (não por entrada).
  - Arquivo `reviewed` com PT alterado: a skill mostra o diff do PT desde a última tradução e **pergunta, arquivo por arquivo**, se pode retraduzir (constituição 2.1.0). Sem um "sim", o arquivo fica intacto e continua `stale`. Nos JSON, só as entradas cujo PT mudou são traduzidas.
  - Se o CV EN ou o perfil EN mudar, a skill roda `npm run cv:pdf -- --stale`, que regenera só o PDF desatualizado.
- **Na esteira de produção (fluxo normal de uma mudança de conteúdo):**
  1. Branch de feature → escrever/editar o PT.
  2. No Orca, rodar `/translate-pt-en` → o EN é gerado como `auto` na **mesma branch**.
  3. Revisar o diff do EN; se estiver bom, rodar `npm run translate:stamp -- --reviewed <arquivo EN>` (ou deixar `auto`, e o post mostra o aviso "Tradução automática"; JSON `auto` não mostra aviso).
  4. Commit → PR → CI → preview da Vercel → merge em `main` (produção).
  - Se faltar qualquer EN, **o build falha** (o loader de conteúdo valida o par PT/EN), localmente, no CI e na Vercel. O CI também roda `translate:status`, que falha com `missing` e **avisa** se houver EN `stale`. O CI nunca chama LLM.
  - O build da Vercel só lê arquivos EN já commitados: nenhum token é gasto no deploy, e o site builda sem o Claude.
- **Opcional, depois:** uma GitHub Action manual (`workflow_dispatch`) com `anthropics/claude-code-action`, autenticada pela assinatura via `CLAUDE_CODE_OAUTH_TOKEN` (gerado com `claude setup-token`, guardado em GitHub Secrets). Usa a mesma skill e abre um PR. Só vale se eu quiser traduzir sem abrir o Orca; para o PR disparar o CI, usar PAT ou GitHub App.
- **Custo:** R$ 0 a mais. Consome o limite de uso da assinatura, não cobra tokens. Se a assinatura acabar, o EN pode ser escrito à mão; nada no build depende do Claude.
- **Alternativas descartadas:** API paga da Anthropic (custo por token, separado da assinatura); Lingo.dev (outro serviço e outra conta).

### Currículo (CV): web + impressão + PDF
- **Fonte única:** `content/cv/pt.json` e `en.json`.
- A página `/[locale]/about` renderiza esses dados e tem CSS `@media print`.
- O PDF é gerado **fora da Vercel**: script Playwright → `public/cv-pt.pdf` e `public/cv-en.pdf`. Rodar Chromium numa função da Vercel Hobby estoura o limite de tamanho e o timeout.
- O hash da fonte é gravado junto ao PDF. **O CI falha se o PDF estiver desatualizado.**

### CI e testes — custo zero
- **Playwright:** ferramenta open source da Microsoft, gratuita. Abre um navegador de verdade (Chromium) e simula um visitante: clica, troca idioma, verifica o que aparece. Já é usada para gerar o PDF, então não adiciona dependência nova.
- **GitHub Actions:** minutos ilimitados em repositórios públicos (`italohmb/island` é público). Custo: R$ 0.
- **O CI roda:** lint, typecheck, build, smoke tests Playwright (idioma, tema, rotas, impressão) e a checagem do PDF do CV. A partir da Spec 003, também `translate:status` (sem LLM).

---

## Parte 2 — Comandos

### Passo 1: Constituição

```text
/speckit-constitution
SUBSTITUIR a constituição atual por completo. Remover todos os princípios I–VII atuais (microsserviços, Docker/Kubernetes, Prometheus/Grafana, alertas, runbooks, branch dev) e as seções que dependem deles. Nova versão: 2.0.0 (MAJOR), com Sync Impact Report explicando a remoção.

Contexto: site pessoal minimalista (Home, Blog e Sobre/Currículo), desenvolvido no Orca, focado em manutenção de longo prazo e custo zero na Vercel Hobby.

Princípios:
1. Custo zero na Vercel Hobby: páginas públicas usam geração estática (SSG). Proibido depender de banco pago ou de processamento pesado em runtime (geração de PDF, tradução sob demanda) em Serverless Functions. Preferir sempre ferramentas gratuitas; qualquer serviço pago deve ser opcional e justificado no plano.
2. Bilíngue com PT como fonte: Português é o idioma fonte e o padrão. A raiz `/` leva a `/pt`, ou ao idioma salvo pelo visitante; sem detecção por Accept-Language. Inglês é mantido em paridade por arquivos versionados no Git, com metadados de automação de tradução (sourceHash, translationStatus) que nunca sobrescrevem uma revisão humana.
3. Simplicidade visual e acessibilidade: estética limpa e tipográfica. Tema com dois estados (claro/escuro): segue o sistema operacional na primeira visita, um botão alterna, a escolha persiste, sem flash ao carregar. Conformidade WCAG AA e Lighthouse >= 95 nas páginas públicas.
4. Conteúdo tipado e validado no build: todo conteúdo (posts, CV, textos de UI) tem schema; conteúdo inválido faz o build falhar.
5. Fonte única para o currículo: a página Sobre/Currículo e os PDFs para download derivam dos mesmos dados estruturados. O CI falha se um PDF estiver desatualizado em relação à fonte.
6. Arquitetura extensível sem excesso: o schema de posts prevê campos opcionais futuros (ex.: audioUrl) e a estrutura de rotas permite adicionar Route Handlers (ex.: newsletter) sem refatorar o núcleo. Não construir nada antes de ser necessário.
7. Qualidade automatizada: o CI (GitHub Actions) roda em todo PR e push para main: lint, typecheck, build e smoke tests de navegador (troca de idioma, tema, rotas principais, layout de impressão). Toda mudança de comportamento adiciona ou atualiza testes.
8. Versionamento e fluxo: arquivo `VERSION` (SemVer) e `CHANGELOG.md` (Keep a Changelog) atualizados a cada release; tag de release igual ao VERSION. Trabalho em branches de feature com PR para main; main é produção (deploy automático na Vercel) e cada PR tem preview.

Nomes de bibliotecas não pertencem à constituição; ficam nos planos de cada feature.
```

---

### Passo 2: Spec 001 — Fundação, tema, i18n, Home e Sobre/CV

```text
/speckit-specify
Construir a fundação do site pessoal minimalista bilíngue (PT/EN), inspirado no visual limpo do Portfolio Blog Starter da Vercel e na fluidez de tema/idioma do Candeia.blog.

Requisitos:
1. Navegação global, idioma e tema:
   - Cabeçalho minimalista com links para Home, Blog e Sobre/Currículo. O link Blog pode levar a uma página "em breve" até a Spec 002.
   - Seletor de idioma (PT | EN) que mantém o usuário na página equivalente ao trocar de idioma e salva a escolha.
   - Na raiz (`/`), redirecionar para o idioma salvo; sem escolha salva, para `/pt`. Não usar Accept-Language.
   - Botão de tema com dois estados (claro/escuro). Na primeira visita, o tema segue o sistema operacional. Ao clicar, alterna e salva a escolha. Sem flash de tema errado ao recarregar.
   - `hreflang` alternates entre as versões PT e EN de cada página, com `x-default` apontando para PT.
2. Home:
   - Apresentação curta e objetiva, com links de contato e redes.
   - Sem lista de posts nesta spec (entra na Spec 002).
3. Sobre & Currículo (web + impressão + PDF):
   - Seção "Sobre mim" + currículo completo estruturado (experiência, formação, habilidades, idiomas).
   - Estilo `@media print` dedicado: Ctrl+P gera um documento limpo, sem cabeçalho/rodapé do site, botão de tema, seletor de idioma ou outros botões.
   - Link visível "Baixar CV em PDF" que entrega o PDF estático do idioma ativo.
   - O PDF deve ser idêntico ao conteúdo da página; se a fonte do CV mudar sem o PDF ser regenerado, o CI deve falhar.
4. Qualidade:
   - CI no GitHub Actions: lint, typecheck, build, smoke tests de navegador e checagem de PDF desatualizado.
   - Criar `VERSION` e `CHANGELOG.md` iniciais.
```

Refinamento e execução:

```text
/speckit-clarify
```

```text
/speckit-plan
Usar Next.js App Router + TypeScript estrito + Tailwind CSS + next-intl.
- Rotas em `src/app/[locale]/` (`pt`, `en`) com `generateStaticParams`; textos de UI em `messages/pt.json` e `messages/en.json`.
- Tema com `next-themes` (ou script inline equivalente no `<head>`), atributo `class` para o modo escuro do Tailwind, padrão vindo do sistema, botão alternando apenas light/dark.
- CV em `content/cv/pt.json` e `content/cv/en.json`, validados com Zod. O build falha se faltar o arquivo EN, ou se `messages/en.json` não tiver todas as chaves de `messages/pt.json` (paridade da constituição).
- Script `scripts/generate-cv-pdf.ts` (Playwright) que abre a rota renderizada em modo print e salva `public/cv-pt.pdf` e `public/cv-en.pdf`, gravando o hash da fonte (ex.: `public/cv-pdf.hash.json`). Rodar localmente com `npm run cv:pdf`; o CI só verifica se o hash bate. Chromium nunca roda na Vercel.
- `.github/workflows/ci.yml`: lint, typecheck, build, Playwright smoke tests e checagem do hash do PDF. Tudo gratuito (repo público).
```

```text
/speckit-tasks
```

```text
/speckit-checklist Validar: ausência de flash de tema; tema inicial seguindo o sistema e alternância persistida; raiz redirecionando para /pt ou para o idioma salvo; troca de idioma mantendo a página equivalente; hreflang e x-default; layout de impressão; PDFs presentes e com hash atualizado; CI verde.
```

```text
/speckit-analyze
```

```text
/speckit-implement
```

---

### Passo 3: Spec 002 — Blog MDX, SEO e RSS

```text
/speckit-specify
Adicionar o Blog bilíngue em MDX, inspirado na leitura simples do Portfolio Blog Starter e na estrutura multilíngue com RSS do Candeia.blog.

Requisitos:
1. Estrutura de conteúdo:
   - Posts em MDX organizados por slug compartilhado e idioma (mesmo slug em PT e EN).
   - Rascunhos (`published: false`) não aparecem em produção.
   - Frontmatter preparado para a automação de tradução (`sourceHash`, `translationStatus: "source" | "auto" | "reviewed"`) e para o futuro player de áudio (`audioUrl` opcional). Frontmatter inválido faz o build falhar.
2. Listagem (`/pt/blog`, `/en/blog`):
   - A própria página do blog tem o formato de arquivo (inspirado no Blog Archive do hereismari.github.io): posts publicados agrupados por ano e mês, com contagem por grupo, em linhas compactas, simples e limpas. Por padrão, do mais novo para o mais antigo.
   - Cada item é um preview curto: título, data formatada no padrão do idioma, tempo estimado de leitura, tags e resumo de uma linha. O item inteiro é clicável e abre a página do post.
   - Filtros: por tag (uma ou mais) e por data (ano, e mês dentro do ano). Ordenação alternável: mais novos primeiro ou mais antigos primeiro (inverte também a ordem dos grupos). Os grupos e contagens refletem os filtros ativos.
   - Filtros e ordenação ficam na URL (ex.: `?tag=dados&ano=2026&ordem=antigos`), para o link ser compartilhável e o botão voltar funcionar. Sem JavaScript, a lista completa aparece na ordem padrão.
   - Estado vazio claro quando nenhum post bate com os filtros, com ação para limpar os filtros.
   - Tudo estático: a filtragem roda no navegador sobre um índice gerado no build, sem função na Vercel.
3. Página do post:
   - Tipografia otimizada para leitura longa; syntax highlighting que funciona nos temas claro e escuro; citações, listas, imagens otimizadas e âncoras nos subtítulos.
   - Metadados de SEO, OpenGraph/Twitter Cards e `hreflang` entre as versões PT e EN do mesmo post.
   - Aviso discreto quando `translationStatus === "auto"` ("Tradução automática").
   - Paridade obrigatória: todo post em PT tem a versão EN com o mesmo slug. Se faltar o EN, o build falha com uma mensagem que indica o slug. Trocar de idioma num post leva sempre ao mesmo post no outro idioma. Até a Spec 003, o EN é escrito à mão.
   - Navegação no rodapé do post para o post anterior e o próximo (inspirada no "Next" do design-principles.info), sempre no mesmo idioma.
   - Área do player de áudio prevista no cabeçalho do post, mas sem renderizar UI vazia enquanto não houver `audioUrl`.
4. Home:
   - Adicionar a lista dos posts mais recentes no idioma atual.
5. Feeds RSS:
   - Feeds RSS 2.0 válidos em `/pt/rss.xml` e `/en/rss.xml` (título, descrição, link canônico, data).
   - Autodiscovery no `<head>` (`<link rel="alternate" type="application/rss+xml">`) e link visível no rodapé ou no blog.
6. Métricas de acesso:
   - Vercel Web Analytics (gratuito no Hobby, sem cookies) contando page views em todas as páginas, sem afetar Lighthouse ≥ 95 nem exigir banner de consentimento.
7. Qualidade:
   - Smoke tests para listagem agrupada por ano/mês, navegação anterior/próximo, filtros (tag, data), ordenação, estado vazio, clique no preview, página de post, troca de idioma num post e feeds RSS.
   - Teste do loader: um post PT sem EN faz a validação falhar.
```

Refinamento e execução:

```text
/speckit-clarify
```

```text
/speckit-plan
Arquivos `content/posts/<slug>/pt.mdx` e `en.mdx`. Listagem renderizada no servidor com todos os posts; um componente cliente pequeno lê `searchParams` no navegador e filtra/ordena (sem `dynamic` no servidor, a página continua estática). Loader próprio: `gray-matter` para o frontmatter + schema Zod (validação no build, incluindo `sourceHash`, `translationStatus` e `audioUrl` opcionais; o loader faz o build falhar se um `pt.mdx` não tiver o `en.mdx` correspondente) + `@mdx-js/mdx` (`evaluate`) para renderizar (o `next-mdx-remote` foi arquivado em 2026; ver `specs/002-blog-mdx/research.md` R1). Não usar Contentlayer nem Velite. Tailwind Typography para o corpo do post. `rehype-pretty-code` (Shiki) com temas duplos claro/escuro, gerado estaticamente. Analytics via `@vercel/analytics` (`<Analytics />` de `@vercel/analytics/next` no layout raiz; ativar Web Analytics no painel da Vercel). Feeds RSS via Route Handlers estáticos (`export const dynamic = "force-static"`), servidos pela CDN sem custo de função.
```

```text
/speckit-tasks
```

```text
/speckit-analyze
```

```text
/speckit-implement
```

---

### Passo 3b: Spec 007 — Refinamento visual e avatar

Rodar depois da Spec 002, para o refinamento cobrir também a listagem e a página de post. O número do diretório que o Spec Kit cria segue a ordem de execução (provavelmente `003-...`), não o rótulo "007".

```text
/speckit-specify
Refinar a identidade visual do site para ficar mais próxima das quatro referências, que seguem o mesmo estilo minimalista, adicionar meu avatar no Sobre e criar a página de Projetos.

O que seguir de cada referência:
- Candeia.blog (referência principal de visual): as cores, as fontes e a diagramação.
- Portfolio Blog Starter da Vercel: coluna estreita, tipografia limpa, quase sem cor.
- design-principles.info: o fluxo de leitura com "próximo artigo" no rodapé (já na Spec 002) e o player de áudio (referência para a Spec 005).
- hereismari.github.io: a estrutura geral, a aba Blog Archive (formato da página do blog, já na Spec 002) e a aba Coding (vira a página Projetos abaixo). Não seguir a escrita da Home nem da página de resumo dela.

Requisitos:
1. Avatar:
   - Foto minha no topo da seção Sobre (`/pt/about`, `/en/about`), circular, com texto alternativo nos dois idiomas.
   - Imagem otimizada (tamanhos responsivos, formato moderno, sem deslocamento de layout) e servida estaticamente.
   - O avatar não aparece na impressão nem no PDF do CV (decidido: o CV continua só texto).
   - Foto já no repositório: `src/assets/avatar.jpg` (recorte quadrado 1200×1200, sem metadados EXIF).
2. Sistema visual:
   - Tokens únicos de cor, tipografia e espaçamento para os temas claro e escuro, com contraste WCAG AA.
   - Uma família tipográfica para texto e uma monoespaçada para metadados e código; carregadas sem flash e sem custo.
   - Cabeçalho com wordmark e navegação curta; seletores de idioma e tema discretos; rodapé com contato e links.
   - Coluna de leitura estreita e consistente em Home, Blog, post e Sobre; hierarquia clara de títulos.
   - Micro-interações sutis (hover, foco visível, transição de tema) que respeitam `prefers-reduced-motion`.
3. Página Projetos (`/pt/projects`, `/en/projects`), inspirada na aba Coding do hereismari.github.io:
   - Lista dos meus projetos e repositórios do GitHub: nome, descrição curta (PT e EN), linguagens/tecnologias, link para o repositório e, se houver, link para demo.
   - Conteúdo versionado e validado no build (mesma regra de paridade PT/EN); sem chamar a API do GitHub em tempo de execução.
   - Link "Projetos" no cabeçalho.
4. Aplicar a Home, Blog (listagem, filtros, post), Projetos, Sobre/CV e 404, sem mudar o conteúdo existente nem as rotas existentes.
5. Qualidade:
   - Lighthouse ≥ 95 nas quatro categorias e axe sem violações continuam valendo.
   - Teste visual básico (screenshots Playwright claro/escuro, PT/EN) das páginas principais para evitar regressões.
```

Refinamento e execução: `/speckit-clarify` (referências e avatar já decididos acima; faltam detalhes como cor de destaque e quais repositórios entram em Projetos) → `/speckit-plan` → `/speckit-tasks` → `/speckit-analyze` → `/speckit-implement`.

---

### Passo 4: Spec 003 — Automação de tradução PT → EN

Rodar logo depois que o Blog funcionar.

```text
/speckit-specify
Criar o fluxo automatizado de tradução do Português (fonte) para o Inglês (destino), permitindo revisão humana sem perder edições manuais.

Requisitos:
1. Detecção de mudanças:
   - Identificar posts (`pt.mdx`), currículo (`cv/pt.json`) e textos de UI (`messages/pt.json`) novos ou modificados, comparando o hash do PT atual com o `sourceHash` do equivalente em EN.
2. Regras de tradução:
   - Traduzir título, resumo, corpo e textos de UI com tom natural, técnico e profissional.
   - Preservar intactos: blocos de código, nomes de variáveis e comandos, URLs, tags de componentes MDX/JSX e a estrutura JSON.
3. Proteção de revisão humana:
   - Arquivos gerados recebem `translationStatus: "auto"`.
   - Arquivo EN com `translationStatus: "reviewed"` e `sourceHash` igual ao PT: não reescrever.
   - PT alterado depois da revisão: regerar como `auto`, num PR, para o diff ficar visível.
4. Execução e custo:
   - A tradução é feita pelo Claude dentro do Claude Code, usando a assinatura que já tenho, sem chave de API paga. É disparada por um comando do projeto (`/translate-pt-en`) que usa um prompt de tradução versionado no repositório.
   - Detecção de pendências e gravação de `sourceHash` são feitas por scripts determinísticos (`translate:status`, `translate:stamp`), nunca pelo LLM.
   - A tradução roda sob demanda, na mesma branch de feature da mudança em PT, antes do PR. Nunca roda a cada push, no CI ou no build da Vercel.
   - Todo arquivo PT precisa de um EN: se faltar, o build falha (regra já criada nas Specs 001 e 002). O CI também executa `translate:status`: falha com `missing` e avisa sobre traduções `stale`. O CI nunca chama um LLM.
   - O site continua buildando e o EN continua editável à mão sem o Claude.
   - Atualizar o PDF EN do CV quando o `cv/en.json` mudar.
```

Refinamento e execução:

```text
/speckit-clarify
```

```text
/speckit-plan
Tradução via Claude Code com a assinatura (Pro/Max), não via API.
- Skill do projeto em `.agents/skills/translate-pt-en/SKILL.md` (exposta em `.claude/skills` pelo symlink), invocada como `/translate-pt-en`. Contém o prompt de tradução: tom natural, técnico e profissional; glossário de termos que ficam em inglês ou em português; regras de preservação (código, comandos, URLs, componentes MDX/JSX, chaves JSON); passo a passo: rodar `npm run translate:status`, traduzir só os pendentes, gravar EN com `translationStatus: "auto"`, rodar `npm run translate:stamp` e `npm run content:check`.
- `scripts/translate-status.ts`: hash SHA-256 do PT normalizado (frontmatter traduzível + corpo; para JSON, conteúdo canônico), compara com `sourceHash` do EN e lista `missing` | `stale` | `ok`. Flag `--ci`: exit 1 se houver `missing`; warning para `stale`.
- `scripts/translate-stamp.ts`: grava `sourceHash` nos EN recém-traduzidos. Para JSON (CV e UI), metadados num arquivo ao lado (ex.: `content/cv/en.meta.json`, `messages/en.meta.json`) para não poluir o schema.
- Adicionar `translate:status --ci` ao `.github/workflows/ci.yml`.
- Opcional, não no MVP: `.github/workflows/translate.yml` com `workflow_dispatch` + `anthropics/claude-code-action`, autenticado por `CLAUDE_CODE_OAUTH_TOKEN` (GitHub Secret), usando a mesma skill e abrindo PR com PAT/GitHub App para disparar o CI.
```

```text
/speckit-tasks
```

```text
/speckit-analyze
```

```text
/speckit-implement
```

Uso no dia a dia, depois da Spec 003: editar PT → `/translate-pt-en` → revisar o EN (`npm run translate:stamp -- --reviewed <arquivo>` se ok) → commit → PR → CI → preview → merge.

---

### Futuro — rodar só depois do MVP publicado e validado na Vercel

#### Spec 004 (v1.1) — Newsletter

```text
/speckit-specify
Permitir que visitantes se inscrevam na newsletter do site para receber um e-mail automático sempre que um novo post for publicado.

Requisitos:
- Formulário minimalista no rodapé e ao final de cada post, pedindo o e-mail e registrando automaticamente o idioma atual (PT ou EN) do visitante.
- Inscrição com confirmação (double opt-in) e link de descadastro em 1 clique.
- Envio automático apenas quando um post inédito for publicado (não reenviar em edições ou correções), no idioma do assinante.
- Operar dentro de tiers gratuitos compatíveis com a Vercel Hobby (sem banco de dados pago nem workers persistentes).
```

Nota para o `/speckit-plan`: considerar Resend Audiences ou a API do Buttondown + GitHub Action que detecta posts novos no merge para `main` e dispara o envio. Confirmar os limites do tier gratuito na época.

#### Spec 005 (v2.0) — Áudio por post com voz clonada

Referência de UI do player: o player de áudio do design-principles.info.

```text
/speckit-specify
Adicionar a cada post a opção de ouvir o artigo completo narrado pela minha voz clonada, com geração automática, inspirada na experiência de áudio do site design-principles.info.

Requisitos:
- Player discreto no topo do post: play/pause, barra de progresso, tempo atual/total e velocidade 1x / 1.25x / 1.5x / 2x.
- O player só aparece quando há áudio disponível para aquele post e idioma.
- O áudio é gerado automaticamente na publicação ou em atualização substancial do post, a partir do texto limpo do MDX (sem URLs cruas; blocos de código longos removidos ou resumidos), no idioma correspondente (PT ou EN).
- O áudio não pode degradar a performance inicial da página nem gerar custo recorrente de servidor na Vercel Hobby.
```

Nota para o `/speckit-plan`: pipeline em GitHub Actions disparado ao criar ou alterar um post → script limpa o MDX → API de clonagem de voz (ex.: ElevenLabs) → upload do `.mp3` em storage gratuito (Cloudflare R2 ou Vercel Blob) → grava `audioUrl` no frontmatter. **Atenção ao custo:** clonagem de voz costuma exigir plano pago. Confirmar preço antes de especificar.

#### Spec 006 — Quick thoughts (pensamentos rápidos)

```text
/speckit-specify
Adicionar "quick thoughts": textos curtos e pessoais, no estilo de um tweet, publicados no meu próprio site sobre qualquer assunto (não uso Twitter).

Requisitos:
- Página própria (`/pt/thoughts`, `/en/thoughts`) com todos os pensamentos, do mais recente para o mais antigo.
- Na Home, lista dos pensamentos mais recentes, com link para a página completa.
- Cada pensamento mostra data e hora em que foi escrito, no formato do idioma, e também o tempo relativo ("há 2 horas").
- Texto curto, com limite de caracteres (ex.: 280).
- Publicação rápida só por mim, sem conta de usuário e sem senha: na própria página há uma caixa de texto e um botão "Publicar" que só funcionam depois de eu confirmar com a passkey do meu Mac ou celular (Touch ID / Face ID). Visitantes não veem o formulário.
- O pensamento publicado aparece no site em poucos minutos, sem eu abrir o GitHub.
- Manter custo zero e páginas estáticas: o pensamento vira um arquivo versionado no Git, e o site é reconstruído.
```

Nota para o `/speckit-clarify` e o `/speckit-plan`:
- **Fluxo recomendado:** formulário → passkey (WebAuthn) → Route Handler valida a assinatura com a chave pública guardada em variável de ambiente → dispara `repository_dispatch` → GitHub Action cria branch, arquivo e PR com auto-merge → CI → merge → deploy (~2–4 min). Não há push direto em `main` (princípio VIII). Sem banco, sem login; cabe no Hobby. A chave da passkey é cadastrada uma vez por aparelho. Proteções: desafio de uso único com expiração, rate limit e limite de tamanho.
- **Atalho iOS/macOS (preferido para começar):** pede o texto e dispara o mesmo `repository_dispatch`, com token fino (só este repo). Pode ser a primeira entrega da Spec 006, antes do formulário com passkey.
- **Descartado:** e-mail virando pensamento. Exige serviço de e-mail de entrada com webhook (pago ou mais uma conta) e é fácil falsificar o remetente.
- **Tradução — decidido (2026-12-17): pensamentos são monolíngues.** Aparecem nas duas versões do site no idioma em que foram escritos, com `lang` correto no HTML para o navegador oferecer tradução. Exige emendar a constituição (princípio II, exceção de paridade para quick thoughts; MINOR) via `/speckit-constitution` ao iniciar a Spec 006.
- **Hora:** gravar data/hora com fuso (ISO 8601); o tempo relativo é calculado no navegador para não exigir rebuild.
