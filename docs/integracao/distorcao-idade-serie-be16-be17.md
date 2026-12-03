# Integração da Distorção Idade-Série — FE18/FE19/FE20 × BE16/BE17 (sprint 6)

**Cards:** [FE18 #87](https://tree.taiga.io/project/rebecamendonca-sie-v2/task/87), [FE19 #88](https://tree.taiga.io/project/rebecamendonca-sie-v2/task/88) e [FE20 #89](https://tree.taiga.io/project/rebecamendonca-sie-v2/task/89) × [BE16 #84](https://tree.taiga.io/project/rebecamendonca-sie-v2/task/84) e [BE17 #85](https://tree.taiga.io/project/rebecamendonca-sie-v2/task/85). Serve de insumo para QA10, QA11 e QA13.
**Data:** 01/12/2026. **Front:** `labes-ui`, branch `sprint-6`. **Back:** `rbecamend/labes-api`, branch `feature/sprint6-dados` (`48de7d5`, merge do PR #30).

## Resumo

- **A integração funciona.** O back real responde a todas as combinações da base, e o front mostra exatamente o que a API devolve: zero divergência em 2.652 pontos da análise temporal, mais as comparações, a visão geral e todos os erros.
- **Bloqueio para produção:** a BE16/BE17 ainda não está na `main` do back, então a API publicada no Render responde 404 nas rotas da distorção. Até o merge, o front publicado no Vercel continua com os dados fictícios (com o aviso de prévia), sem tela quebrada.
- **Contrato:** a BE17 saiu diferente da proposta do front. O front foi ajustado ao contrato publicado (seção 3, problema 3).

| #   | Problema                                                       | Tipo                         | Situação                  | Com quem     |
| --- | -------------------------------------------------------------- | ---------------------------- | ------------------------- | ------------ |
| 1   | BE16/BE17 fora da `main` do back: a API publicada responde 404 | **Bloqueante para produção** | Aberto                    | Back         |
| 2   | Carga TDI (DAD10) no banco do Render não verificada            | Risco                        | Aberto                    | Dados e back |
| 3   | Contrato da BE17 diferente da proposta do front                | Divergência de contrato      | **Resolvido no front**    | Front        |
| 4   | Validação feita em SQLite, sem o PostgreSQL do warehouse       | Limitação do teste           | Aberto                    | QA10         |
| 5   | Prévias do Vercel (por branch) bloqueadas pelo CORS da API     | Ambiente                     | Aberto (opcional)         | Back         |
| 6   | Uma célula inconsistente derruba a resposta inteira (503)      | Observação                   | Comportamento por desenho | Back e QA    |
| 7   | Várias chamadas por tela (uma por indicador ou item)           | Observação de desempenho     | Monitorar em produção     | Back e front |
| 8   | Um teste do FE17 estoura o tempo na suíte completa             | Pré-existente, fora daqui    | Aberto                    | Front        |

## 1. Como foi testado

Não há warehouse PostgreSQL com a carga TDI no ambiente local. Por isso o back rodou **com o código real** (rotas, services, schemas e repositório da BE16/BE17), trocando só o acesso ao banco: o `_execute` do repositório passa a ler de um SQLite em memória, o mesmo método da fixture `tests/tdi/conftest.py` do back. A base é a completa dos CSVs normalizados da DAD09 (`docs/distorcao-idade-serie/evidencias/normalizado_2022.csv` a `_2025.csv`): **21.386 células, 22 municípios, 2022–2025**, inclusive os marcadores `--`. A data de carga é simulada (30/11/2026).

1. **Varredura do back** (`scripts/varrer_api.py`): todas as combinações reais nas duas rotas, conferindo a BE16 contra a BE17 e os erros.
2. **Front contra o back:** facade, mapper e cliente gerado com `HttpClient` real (sem mocks), em 8 cenários.
3. **Testes unitários e build** dos três ambientes (`production`, `vercel`, `development`).

## 2. Resultados

### 2.1 Back (BE16 e BE17)

| Verificação                                                                | Resultado                                                                   |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| BE17: 22 municípios × 6 dependências × 3 localizações × 17 indicadores     | **6.732 de 6.732 com HTTP 200**                                             |
| Pontos devolvidos (2022–2025)                                              | 26.928: 15.567 disponíveis, 5.819 não informados (`--`), 5.542 sem registro |
| Zeros publicados (taxa 0 com estado `disponivel`)                          | 472, todos mantidos como 0                                                  |
| BE16: 22 municípios × 4 anos × 6 dependências × 3 localizações             | **1.584 de 1.584 com HTTP 200**                                             |
| Mesma taxa na BE16 e na BE17 para o mesmo município, ano, recorte e medida | **0 divergência** em 26.928 comparações                                     |
| Exemplo conciliado da DAD09 (Abaetetuba, EF total, Total/Total)            | 19,5 → 19,5 → 18,9 → 17,0; variação −2,5 p.p.                               |
| Desempenho local (SQLite, 8 chamadas em paralelo)                          | 8.316 chamadas em 1 min 52 s (~74 por segundo)                              |

Erros devolvidos pelo back:

| Caso                                          | HTTP | Corpo                                                                          |
| --------------------------------------------- | ---- | ------------------------------------------------------------------------------ |
| Município fora da dimensão (`1599999`)        | 404  | `{"code": "not_found", "message": "Município 1599999 não encontrado…"}`        |
| Intervalo de um ano (2024–2024)               | 422  | `{"code": "validation_error", "message": "O período deve conter…"}`            |
| Etapa incompatível com a série                | 422  | `{"code": "validation_error", "message": "A série selecionada não pertence…"}` |
| Série fora do catálogo, ano fora de 2022–2025 | 422  | `{"detail": [...]}`, formato de validação do FastAPI                           |

### 2.2 Front contra o back

| Cenário                                                                                                         | Resultado                                                                                                                                             |
| --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ambiente local (`environment.ts`) usa a API                                                                     | OK (`distorcaoFicticia: false`)                                                                                                                       |
| Catálogo (`/filtros`) × catálogo do front                                                                       | Iguais: 17 chaves, mesma ordem, etapa, nível **e rótulos**; 22 municípios, 4 anos, 6 redes, 3 localizações                                            |
| FE19, análise padrão de Abaetetuba                                                                              | Reconcilia a DAD09 (19,5 → 17,0; −2,5 p.p.); fonte INEP com URL e data de carga                                                                       |
| FE19, varredura: Abaetetuba em todas as redes e localizações + os outros 21 municípios no Total, 17 indicadores | 39 recortes, 2.652 pontos (2.167 disponíveis, 383 não informados, 102 sem registro): **0 divergência** de estado, valor ou variação em relação à BE17 |
| FE20, redes de Abaetetuba no Ensino Médio                                                                       | Total 33,9 → 24,2 (−9,7 p.p.); Pública 35,8 → 25,6 (−10,2); Privada 10,2 → 6,7 (−3,5)                                                                 |
| FE18, Abaetetuba Pública/Rural sem ano                                                                          | Usa 2025 (último exercício); as 17 medidas iguais à BE16                                                                                              |
| Município inexistente (FE19 / FE18)                                                                             | `not_found`: "Município não encontrado na fonte consultada." / "Município ou recorte não encontrado na base de Distorção Idade-Série."                |
| Recorte inválido, nos dois formatos de 422                                                                      | `validation_error` com a mensagem de recorte inválido                                                                                                 |
| API fora do ar                                                                                                  | `network_error`: "Erro ao carregar os dados. A fonte de dados está indisponível."                                                                     |

**Testes unitários:** 235, dos quais 234 passam. O que falha é o problema 8, que não tem relação com a integração. **Build:** `production`, `vercel` e `development` compilam.

## 3. Problemas

### 1. BE16/BE17 fora da `main` do back — bloqueante para produção

Os PRs da sprint 6 (#27 DAD10, #28 BE16, #29 BE18, #30 BE17) foram mergeados em `feature/sprint6-dados`, não na `main`. Até 01/12 não havia PR aberto dessa branch para a `main`. O Render publica a `main` automaticamente (`render.yaml`: `branch: main`, `autoDeployTrigger: commit`), então a API publicada (`labes-api-olw6.onrender.com`) responde **404** em `GET /distorcao-idade-serie/filtros`.

**Efeito no front:** o Vercel publica a `main` do front com `environment.vercel.ts`. Com a API sem as rotas, as três telas da distorção ficariam com erro. Por isso `distorcaoFicticia` está `true` no Vercel e na produção: as telas seguem com a prévia fictícia e o aviso.

**Para resolver:** merge de `feature/sprint6-dados` na `main` do `labes-api`, e depois os passos da seção 4.

### 2. Carga TDI no banco do Render não verificada — risco

A BE16/BE17 lê a view `gold.fato_tdi_municipal` (DAD10) e a tabela `gold.tdi_carga_municipal`. Sem essa carga no banco do Render (`sie-db`), as rotas respondem **503** (`warehouse_unavailable`: "Nenhum exercício TDI está carregado no recorte do SIE"), e o front mostra "Erro de carregamento.". Não dá para verificar antes do problema 1.

**Para resolver:** depois do deploy, `GET /distorcao-idade-serie/filtros` no Render tem de devolver 200 com 22 municípios e os anos 2022–2025.

### 3. Contrato da BE17 diferente da proposta do front — resolvido no front

A proposta do front (`docs/contratos/distorcao-idade-serie.md`) pedia várias séries por chamada. A BE17 publicada devolve uma série por chamada:

| Ponto                   | Proposta do front (v0)                                    | BE17 publicada                                                                         | Como o front ficou                                                                         |
| ----------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Rota                    | `/municipios/{co}/serie`                                  | `/municipios/{co}/serie-temporal`                                                      | Cliente regenerado do OpenAPI                                                              |
| Indicadores por chamada | Vários (`indicadores=`)                                   | Um, por `etapa` + `serie`                                                              | Uma chamada por indicador, em paralelo (FE19: até 4; FE20: até 3 itens), todas canceláveis |
| Pontos                  | `data.series[].pontos[]` com `taxa_percentual` e `estado` | `data.serie[].taxa`, a mesma `TaxaTdi` da BE16 (com `valor_original` e `proveniencia`) | O mapper lê `TaxaTdi` direto                                                               |
| Variação                | `situacao`, `motivo`, `taxa_inicial`, `taxa_final`        | `estado` (`disponivel`/`indisponivel`) e `pontos_percentuais`                          | O motivo ("taxa inicial indisponível" etc.) é calculado no front pelos pontos              |
| `descricao`             | `analise_temporal_distorcao_idade_serie_municipio`        | `serie_temporal_distorcao_idade_serie_municipio`                                       | Tipo gerado                                                                                |
| `fonte.url`             | Podia ser `null`                                          | Sempre texto                                                                           | Texto vazio vira "sem link"                                                                |
| Erros 422               | `{code, message}`                                         | `{code, message}` ou `{detail}` (FastAPI)                                              | O front decide pelo status HTTP                                                            |

### 4. Validação só em SQLite — limitação do teste

As consultas da BE16/BE17 rodaram em SQLite, não no PostgreSQL do warehouse. O próprio documento da BE17 (`docs/BE17_API_SERIE_TEMPORAL.md` no back) diz que a validação em PostgreSQL 18.6 e em Python 3.12 está pendente. O comportamento da API e do front não depende do banco, mas SQL específico do PostgreSQL (tipos `Numeric`, fuso da data de carga) só se confirma lá.

**Para resolver:** a QA10 roda a varredura (`scripts/varrer_api.py`) contra o back ligado ao warehouse real.

### 5. Prévias do Vercel bloqueadas pelo CORS — ambiente

A API publicada aceita o domínio de produção (`https://labes-ui.vercel.app` recebe `Access-Control-Allow-Origin`), mas não os domínios de prévia por branch (`labes-ui-git-sprint-6-…vercel.app` não recebe o cabeçalho). Nas prévias, o navegador bloqueia **todas** as chamadas à API, não só as da distorção. Não é efeito desta sprint: vale para qualquer prévia.

**Para resolver (se o time quiser testar nas prévias):** incluir as prévias no CORS do back, por exemplo com `allow_origin_regex` no `CORSMiddleware`, ou listá-las em `ALLOW_ORIGINS` no Render.

### 6. Uma célula inconsistente derruba a resposta inteira — observação

O schema da BE16/BE17 valida cada célula (proveniência com `linha ≥ 10` e SHA-256 em hexadecimal, taxa igual ao valor original etc.). Uma célula fora da regra faz a rota inteira responder **503** (`source_data_inconsistent`): a visão geral perde as 17 medidas, e a série perde o período todo. Isso apareceu ao montar a base local, com números de linha menores que 10, e foi corrigido no script. É o comportamento pretendido (não mostrar dado sem garantia), mas vale saber que uma linha ruim na carga derruba a tela inteira do município. O front mostra "Erro de carregamento.".

### 7. Várias chamadas por tela — observação de desempenho

Cada chamada da BE17 faz 4 consultas (município, anos disponíveis, taxas do período e data de carga). A análise padrão da FE19 (4 indicadores) gera 4 chamadas, ou 16 consultas; a FE20 com 3 itens gera 3. Localmente foram ~74 chamadas por segundo, sem problema. No Render, com PostgreSQL e a latência da rede, vale acompanhar. Se ficar lento, o back pode guardar em cache os anos disponíveis ou aceitar várias séries numa chamada.

### 8. Teste do FE17 estoura o tempo na suíte completa — pré-existente

`indicadores-cards.component.spec.ts` ("a rota da área abre a aba Visão geral") passa sozinho (3/3), mas estoura os 5 s quando roda com a suíte inteira, porque carrega as rotas sob demanda. Já falhava antes desta integração.

## 4. Para ligar os dados reais em produção

1. **Back:** merge de `feature/sprint6-dados` na `main` do `labes-api`; o Render publica sozinho.
2. **Dados:** confirmar a carga TDI no banco do Render (problema 2).
3. **Front:** `distorcaoFicticia: false` em `src/environments/environment.vercel.ts` (e em `environment.prod.ts`, se o servidor `72.60.7.65` também receber o back), PR para a `main`. O Vercel publica sozinho.
4. **QA:** QA11/QA13 em `https://labes-ui.vercel.app/indicadores/distorcao-idade-serie`.

## 5. O que mudou no front

- `openapi.json` e `src/app/core/api`: regenerados do back `48de7d5`. Entram a BE17 e os modelos `SerieTemporalTdi*`.
- `facades/distorcao-idade-serie.facade.ts`: um caminho só. Cada rota tem a versão da API e a fictícia, com os mesmos parâmetros e a mesma resposta do cliente gerado. A chave `DISTORCAO_DADOS_FICTICIOS` vem de `environment.distorcaoFicticia`.
- `mappers/distorcao-idade-serie.mapper.ts`: lê direto os tipos gerados. `ContratoDistorcaoConfere` quebra o build se os valores de indicador, dependência, localização, etapa ou estado do back deixarem de bater com os do front depois de um `npm run generate:api`.
- `mocks/distorcao-idade-serie.mock.ts`: dados fictícios no formato da BE16/BE17, com as mesmas validações e erros do back.
- Removido `models/distorcao-idade-serie.api.ts`, com os tipos provisórios da proposta.
- `src/environments/*`: novo campo `distorcaoFicticia` (local `false`; Vercel e produção `true` até o passo 3 da seção 4).
- Testes da facade e do mapper reescritos para a BE17.

## 6. Como repetir

```bash
# 1. Back real com a base da DAD09 em SQLite (sem warehouse), na pasta do labes-api
#    (com o labes-ui na pasta ao lado)
git checkout feature/sprint6-dados && uv sync
uv run python ../labes-ui/docs/integracao/scripts/servidor_tdi_local.py . 8000

# 2. Varredura do back (outro terminal), na pasta do labes-ui
python3 docs/integracao/scripts/varrer_api.py http://127.0.0.1:8000 > varredura.json

# 3. Front com a API local: o environment.ts já usa distorcaoFicticia: false
npm start   # http://localhost:4200/indicadores/distorcao-idade-serie
```
