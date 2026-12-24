# Integração: análise temporal de Acessibilidade (BE23) e Conectividade (BE24)

**Situação em 24/12/2026.** A BE23 (#120, PR #42) e a BE24 (#123, PR #43) estão na main do `labes-api`. O front já segue os dois contratos. A proposta v0 do front, de 23/12, foi substituída onde o back decidiu diferente. Ainda não foi possível conferir nada no Render (a API publicada não respondeu). As rotas de escola das duas áreas devolvem 500 na main (seção 4).

**Flags:**

| Flag                             | Local (`environment.ts`)              | Vercel e produção                     |
| -------------------------------- | ------------------------------------- | ------------------------------------- |
| `acessibilidadeTemporalFicticia` | `false`: a aba da escola chama a BE23 | `false`: a aba da escola chama a BE23 |
| `conectividadeTemporalFicticia`  | `false`: as duas abas chamam a BE24   | `false`: as duas abas chamam a BE24   |

As flags ficam `false` também no Vercel e em produção, de propósito: enquanto o 500 das rotas de escola (seção 4) não for corrigido, as abas de escola mostram o estado de erro em vez de esconder o problema com dados simulados. Para voltar aos dados simulados, basta passar a flag para `true`. As prévias do Vercel não passam no CORS do back, então o erro nelas não indica problema na rota.

A visão Município de acessibilidade continua simulada com qualquer valor da flag, porque a BE23 não tem essa rota. A tela avisa isso.

**Cards:**

- Acessibilidade (US #108): BE23 #120, FE27 #121 (escola) e FE28 #122 (município).
- Conectividade (H5 #111): BE24 #123, FE29 #124 (escola) e FE30 #125 (município).

## 1. Acessibilidade: BE23

`GET /acessibilidade/analise-temporal/escolas/{co_entidade}/comparacao-municipio?rede_ensino&ano_inicio&ano_fim`

A resposta tem quase o formato da BE13. Por isso a FE27 usa a mesma tela da infraestrutura. O mapper fica em `mappers/acessibilidade-temporal.mapper.ts` e os tipos em `models/acessibilidade-temporal.contrato.ts`. As diferenças em relação à BE13 são estas:

| BE23                                                                                             | Como o front trata                                                                                        |
| ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Não tem `municipio` no topo; cada ponto traz `municipio_referencia` (o município histórico)      | O topo recebe o município do último ano com vínculo. A tela já usa o de cada ponto.                       |
| Não tem `cobertura_indicadores_reduzida` nem `quantidade_escolas_referencia`                     | `false` e "válidos + sem dados", sem inventar regra.                                                      |
| Estado novo `municipio_historico_indisponivel`                                                   | A composição municipal do ano aparece como "sem registro".                                                |
| Não aceita `indicadores` nem `pibid`                                                             | O seletor de indicadores da FE27 fica desligado (`seletorEscola: null`); a tela continua pronta para ele. |
| Intervalo mínimo de 3 anos (`ano_fim - ano_inicio >= 2`); a mensagem de erro fala em "dois anos" | O controle de anos da aba exige 3 (`minimoAnosEscola`).                                                   |
| As 15 métricas do Censo; `qt_*` e `tp_aee` contam como presença quando > 0                       | `INDICADORES_ACESSIBILIDADE` usa as 15, na ordem da API, e as regras da tela explicam a conversão.        |

Exemplo real (banco local, com a correção da seção 4): escola 15068293, EMEF Coronel Raimundo Leão, em Cametá, rede Municipal. De 2023 a 2025, o índice foi 28,57%, 35,71% e 28,57%. A média das demais escolas ficou entre 11% e 12%, com 197 a 198 pares válidos. A amostra está em `mocks/amostra-be23-acessibilidade-escola.json`.

## 2. Conectividade: BE24

- `GET /conectividade/analise-temporal/municipios/{co_municipio}?rede_ensino&pibid&ano_inicio&ano_fim&indicadores` (FE30), no mínimo 2 anos.
- `GET /conectividade/analise-temporal/escolas/{co_entidade}/comparacao-municipio`, com os mesmos parâmetros (FE29), no mínimo 3 anos.

A BE24 não calcula índice: cada métrica é agregada pelo seu tipo. Por isso FE29 e FE30 têm telas próprias, em `pages/conectividade/analise-temporal-*-page/`:

| Tipo       | Métricas                                                        | Gráfico e tabela                                                                                                      |
| ---------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Presença   | 13 campos `in_*`                                                | Percentual de escolas com "sim" entre as respostas válidas. Na escola: Sim/Não e a diferença em pontos percentuais.   |
| Categoria  | `tp_rede_local` (códigos 0 a 3; 9 = não informado)              | Barras empilhadas com a distribuição. Na escola: a categoria dela, anotada no gráfico.                                |
| Quantidade | `qt_desktop_aluno`, `qt_comp_portatil_aluno`, `qt_tablet_aluno` | Média de equipamentos por escola e o total, nunca em percentual. 88888 é valor extremo: fica fora da soma e da média. |

Filtros das duas telas:

- rede;
- PIBID ("com", "sem" ou vazio);
- período;
- as 17 métricas, com pelo menos uma marcada.

Na escola, rede e PIBID recortam só as escolas de referência, e escolher a escola leva a rede dela para o filtro.

As duas telas mostram:

- um seletor da métrica do gráfico;
- os cartões do último ano;
- a cobertura por ano (no município);
- uma tabela com todas as métricas do ano escolhido;
- as regras.

Onde fica cada parte:

- tipos: `models/conectividade-temporal.contrato.ts`;
- mapper: `mappers/conectividade-temporal.mapper.ts`;
- facade: `facades/conectividade-temporal.facade.ts`;
- mock no formato da BE24: `mocks/conectividade-temporal.mock.ts`.

Exemplo real (banco local): Cametá, todas as redes, 2025.

- 226 escolas elegíveis, 221 com informação (97,79%).
- Internet: 70,59% (156 de 221).
- Desktops para alunos: 210 no total, 0,95 por escola.

As amostras estão em `mocks/amostra-be24-*.json`.

A comparação múltipla por índice (protótipo fora do menu) saiu de conectividade, porque a BE24 não tem índice. Em acessibilidade ela continua.

## 3. Casos simulados (modo de prévia)

| Caso                      | Acessibilidade                                                                       | Conectividade                                             |
| ------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| Falha de consulta (503)   | Breves                                                                               | Breves                                                    |
| Zero declarado            | Cametá: nenhuma escola com elevador                                                  | Cametá: nenhuma escola com tablet para alunos             |
| Sem escolas de referência | Rede Federal                                                                         | Rede Federal (`denominador_zero` e `sem_pares_municipio`) |
| Ano sem informação        | INEP múltiplo de 11 em 2024; município com código múltiplo de 7 (ex.: Belém) em 2023 | Os mesmos                                                 |
| Valor extremo             | —                                                                                    | INEP múltiplo de 17: 88888 tablets em 2025                |

## 4. Pendências no back

1. **500 nas duas rotas de escola, para qualquer escola.** O `find_identificacao_escola` de `acessibilidade_comparacao_repository.py` (linha 112) e de `conectividade_temporal_repository.py` (linha 95) chama `f.outerjoin(...)` sobre `fato_*.c`, que é a coleção de colunas, e não a tabela.
   - Correção de uma linha em cada arquivo: `.select_from(fato_acessibilidade.outerjoin(dim_entidade, ...))` e `.select_from(fato_conectividade.outerjoin(dim_entidade, ...))`.
   - Com ela, as duas rotas respondem 200, com os valores das seções 1 e 2.
   - Os testes do back não pegam o erro: os de serviço usam um repositório falso, e o teste SQL da BE23 não passa por essa consulta.
2. **`in_acessibilidade_inexistente` conta como recurso presente.** A BE23 trata esse campo ("nenhum dos recursos") como as demais métricas. Uma escola que declara não ter nenhum recurso ganha um ponto no índice. A proposta do front deixava o campo fora do índice. Falta uma decisão de Dados.
3. **A BE23 não tem visão Município**, que a FE28 pede, nem os parâmetros `indicadores` e `pibid`, que a FE27 pede (seleção de recursos e PIBID "quando aplicável").
4. **Mínimo de anos diferente entre as rotas.** A BE23 e a rota de escola da BE24 pedem 3 anos; a visão Município da BE24 e a BE13 pedem 2. A mensagem do 422 diz "dois anos completos".
5. **Erros de validação** voltam no formato `{"detail": ...}` do FastAPI, não em `{code, message}`. O front trata pelo status (422 → `validation_error`).

## 5. Para conferir no Vercel e em produção

1. Conferir no Render, com `curl`:
   - as três rotas, com dois exercícios;
   - os casos da seção 3 com dados reais;
   - o CORS para o domínio do Vercel.

   Exemplo: `curl "https://labes-api-olw6.onrender.com/conectividade/analise-temporal/municipios/1502103?ano_inicio=2024&ano_fim=2025&indicadores=in_internet"`.

2. Com o 500 corrigido, as abas de escola passam a mostrar os dados sem mudança no front.
3. Quando as rotas entrarem no `openapi.json`, rodar `npm run generate:api` e trocar os tipos de `*.contrato.ts` pelos gerados.
