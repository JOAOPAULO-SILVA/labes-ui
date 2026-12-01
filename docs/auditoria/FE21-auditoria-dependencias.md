# FE21 — Auditoria das dependências do Frontend (sprint 6)

**Card:** [FE21 #94](https://tree.taiga.io/project/rebecamendonca-sie-v2/task/94), história H3 (Qualidade técnica e manutenção).
**Data:** 30/11/2026. **Branch:** `sprint-6`.

## 1. Ambiente da auditoria

| Item                                  | Valor                                                                   |
| ------------------------------------- | ----------------------------------------------------------------------- |
| Commit auditado (antes das correções) | `fb0ca62` (FE17 sobre a `sprint-6`)                                     |
| Node.js                               | 24.21.0                                                                 |
| npm                                   | 11.19.0 (o `packageManager` do projeto declara npm 10.9.3)              |
| Comando                               | `npm audit` e `npm audit --json` sobre o `package-lock.json` versionado |
| Lockfile antes                        | SHA-256 `2fe94e8a4f54d417…`                                             |
| Lockfile depois                       | SHA-256 `da8aac7568432732…`                                             |

**Histórico:** não há registro de auditoria anterior no repositório (docs, README ou mensagens de commit). O resultado “antes” abaixo é a linha de base desta sprint, medida no commit `fb0ca62`.

## 2. Resultado antes das correções

**56 vulnerabilidades:** 4 críticas, 23 altas, 27 moderadas e 2 baixas. Todas tinham correção disponível dentro das versões major atuais, exceto as ligadas ao `minimatch` (seção 4).

| Gravidade      | Pacote (versão)                                                                                                                                                                                 | Direta/transitiva                 | Uso                | Impacto no SIE                                                                                                                                                                                                 |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Alta           | `@angular/core`, `common`, `compiler`, `router`, `forms`, `platform-browser` (21.2.8)                                                                                                           | Diretas                           | **Produção**       | XSS por bypass de sanitização em bindings e namespaces, DoS por OOM em `formatDate`/`formatNumber`, vazamento no `HttpTransferCache`. É o único grupo que vai para o navegador do usuário. **Risco material.** |
| Crítica        | `piscina` 5.1.4                                                                                                                                                                                 | Transitiva (`@angular/build`)     | Build              | Prototype pollution → RCE nas opções do pool de workers do build.                                                                                                                                              |
| Crítica        | `handlebars` 4.7.9                                                                                                                                                                              | Transitiva                        | Dev                | Injeção de JavaScript ao compilar templates.                                                                                                                                                                   |
| Crítica        | `tar` 7.5.13                                                                                                                                                                                    | Transitiva (`@angular/cli`)       | Dev                | Contrabando de arquivos e DoS ao extrair pacotes.                                                                                                                                                              |
| Crítica        | `proxy-addr` 2.0.7                                                                                                                                                                              | Transitiva                        | Dev                | Spoofing de IP em servidor de desenvolvimento.                                                                                                                                                                 |
| Alta           | `vite` 7.3.2, `undici` 7.24.4, `esbuild` 0.27.3                                                                                                                                                 | Transitivas (`@angular/build`)    | Dev server e build | Leitura de arquivos e execução de comando via `launch-editor` no Windows; bypass de TLS e injeção de cabeçalho no cliente HTTP do build.                                                                       |
| Alta           | `postcss` 8.5.9                                                                                                                                                                                 | Direta                            | Build              | Leitura de arquivos `.map` arbitrários via `sourceMappingURL`.                                                                                                                                                 |
| Alta           | `@modelcontextprotocol/sdk`, `hono`, `body-parser`, `ip-address`, `fast-uri`, `js-yaml`, `brace-expansion`, `nanoid`, `zod`, `immutable`, `source-map-js`, `browserslist`, `sigstore`, `pacote` | Transitivas (CLI, ESLint, Vitest) | Dev                | DoS, SSRF e confusão de host em ferramentas locais. Não entram no bundle.                                                                                                                                      |
| Moderada/baixa | `vitest`/`@vitest/mocker`, `typescript-eslint`, `eslint`, `qs`, `glob`, `minimatch`, `@babel/core` e outras 20                                                                                  | Diretas e transitivas             | Dev                | Leitura de arquivos e DoS em ferramentas de teste e lint.                                                                                                                                                      |

**Classificação de uso:** a verificação pelo `package-lock.json` (`"dev": true`) mostra que, das 56, só os 6 pacotes do framework Angular fazem parte da aplicação publicada. As demais afetam a máquina de quem desenvolve e a etapa de build (CI e Vercel).

## 3. Correções aplicadas

Nenhuma correção foi forçada (`npm audit fix --force` **não** foi usado), e não houve mudança de versão major.

1. **`npm audit fix`:** atualizou dependências transitivas dentro dos ranges já declarados (56 → 30).
2. **`ng update @angular/core@21 @angular/cli@21`:** ferramenta oficial, que mantém os pacotes `@angular/*` na mesma versão. Framework e `compiler-cli` passaram de 21.2.8 para **21.2.26** (patch da mesma 21.2, sem migrações). O `package.json` passou a exigir `^21.2.26`, para não voltar a uma versão vulnerável.
3. **`npm update @angular/build`:** 21.2.7 → **21.2.31**, o que trouxe `piscina`, `vite`, `undici` e `esbuild` corrigidos.
4. **`npm audit fix` de novo:** resolveu o restante que tinha correção compatível.

| Pacote                                                                                       | Antes   | Depois  |
| -------------------------------------------------------------------------------------------- | ------- | ------- |
| `@angular/core`, `common`, `compiler`, `router`, `forms`, `platform-browser`, `compiler-cli` | 21.2.8  | 21.2.26 |
| `@angular/build` / `@angular/cli`                                                            | 21.2.7  | 21.2.31 |
| `piscina`                                                                                    | 5.1.4   | 5.3.2   |
| `vite`                                                                                       | 7.3.2   | 7.3.8   |
| `undici`                                                                                     | 7.24.4  | 7.30.1  |
| `esbuild`                                                                                    | 0.27.3  | 0.28.2  |
| `handlebars`                                                                                 | 4.7.9   | 4.7.10  |
| `tar`                                                                                        | 7.5.13  | 7.5.24  |
| `proxy-addr`                                                                                 | 2.0.7   | 2.0.8   |
| `postcss`                                                                                    | 8.5.9   | 8.5.34  |
| `vitest`                                                                                     | 4.1.3   | 4.1.12  |
| `hono`                                                                                       | 4.12.12 | 4.13.23 |
| `js-yaml`                                                                                    | 4.1.1   | 4.3.2   |

## 4. Resultado depois das correções

**17 vulnerabilidades moderadas, 0 altas e 0 críticas.** Todas vêm de um único aviso:

- **GHSA-g3hv-75wg-m249:** `minimatch` < 11.0.1 tem um DoS por amplificação de `globparts`. Os outros 16 itens (`glob`, `ignore-walk`, `pacote`, `cacache`, `sigstore`, `tuf-js`, `@angular-eslint/builder` etc.) só aparecem por dependerem dele.
- **Onde está:** só dentro do `@angular/cli` (instalação de pacotes em `ng add`/`ng update`) e do `@angular-eslint/builder`. É ferramenta de desenvolvimento e não vai para o bundle.
- **Por que ficou:** a única correção é o `minimatch` 11 (major), que o npm só oferece pela Angular CLI 22, outra versão major. Forçar o `minimatch` 11 com `overrides` trocaria a major dentro do `glob` 13 e do `ignore-walk` 8, sem garantia de compatibilidade.
- **Risco residual:** baixo. Exigiria um padrão de glob malicioso numa ferramenta rodada pela própria equipe; o efeito seria travar o processo local.
- **Encaminhamento:** avaliar a migração para Angular 22 (CLI, build e angular-eslint) numa tarefa própria, porque ela muda a major do framework.

## 5. Verificação depois das mudanças

- `npm run lint` e `npm run format:check`: sem erros.
- `ng test`: os 28 arquivos e 220 testes passam (rodado com um worker, por limite de memória da máquina).
- `npm run build` (produção): concluído. O aviso de orçamento do bundle inicial e os de módulos não-ESM (`plotly.js-dist-min`, `leaflet`) já existiam antes.
- Servidor de desenvolvimento reiniciado após a reinstalação: a página de indicadores (quatro cards), a Visão geral da Distorção Idade-Série (três abas) e a análise temporal de infraestrutura (aba Município) carregam. O console só mostrou as chamadas recusadas à API, porque o backend local não estava rodando; a integração com dados não foi testada de novo depois da atualização.

## 6. Limitações

- O `npm audit` cobre só avisos publicados no registro do npm até a data da auditoria; zero críticas e altas **não** significa ausência total de vulnerabilidades.
- Os 4 pacotes com scripts de instalação (`@parcel/watcher`, `esbuild`, `lmdb`, `msgpackr-extract`) continuam como antes; o npm 11 avisa que eles não estão na lista `allowScripts`. Não foram alterados.
- A auditoria não cobre o backend nem a imagem do servidor da Vercel.
