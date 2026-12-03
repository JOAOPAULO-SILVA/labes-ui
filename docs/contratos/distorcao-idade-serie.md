# Proposta de contrato — Distorção Idade-Série (BE16 e BE17)

**Situação:** proposta v0 do frontend, 29/11/2026, **substituída pelo contrato publicado** da BE16/BE17 (OpenAPI do `labes-api`, branch `feature/sprint6-dados`). O front já usa o contrato publicado; as diferenças em relação a esta proposta e o resultado da integração estão em [`docs/integracao/distorcao-idade-serie-be16-be17.md`](../integracao/distorcao-idade-serie-be16-be17.md). Este arquivo fica como histórico.
**Cards:** H1 da sprint 6 — BE16 (visão geral), BE17 (análise temporal), FE18, FE19 e FE20.

~~Até a API existir, o frontend usa dados fictícios neste formato.~~ Desde 01/12/2026 os dados fictícios seguem o formato publicado da BE16/BE17.

## 1. Convenções (as mesmas das rotas BE13 e BE15)

- Prefixo próprio: `/distorcao-idade-serie`, tag `distorcao-idade-serie`.
- Resposta de sucesso: envelope `{ "descricao": "<identificador>", "data": { ... } }`.
- Erro: `{ "code": "<código estável>", "message": "<texto legível>" }`, como o `AppError`.
- Município identificado pelo código IBGE de 7 dígitos (`co_municipio`).
- Séries temporais trazem **todos os anos do intervalo**, em ordem crescente, inclusive os anos sem dado.
- Taxas são as oficiais do INEP, em percentual de 0 a 100, **sem recálculo** e com a precisão publicada.

## 2. Dimensões e valores

### Dependência administrativa (`dependencia`)

`Total`, `Pública`, `Federal`, `Estadual`, `Municipal`, `Privada`. Padrão: `Total`.

`Total` e `Pública` são agregados oficiais do INEP. Não podem ser reconstruídos como média das redes, porque a planilha não traz as matrículas que serviriam de peso.

### Localização (`localizacao`)

`Total`, `Urbana`, `Rural`. Padrão: `Total`.

### Indicadores (`indicador`)

As 17 medidas da planilha municipal. A correspondência com os nomes das colunas do INEP fica com a DAD09/DAD10.

| Chave                                     | Rótulo                               | Etapa         | Nível      |
| ----------------------------------------- | ------------------------------------ | ------------- | ---------- |
| `fundamental_total`                       | Ensino Fundamental — total           | `fundamental` | `etapa`    |
| `fundamental_anos_iniciais`               | Ensino Fundamental — anos iniciais   | `fundamental` | `subetapa` |
| `fundamental_anos_finais`                 | Ensino Fundamental — anos finais     | `fundamental` | `subetapa` |
| `fundamental_1_ano` … `fundamental_9_ano` | Ensino Fundamental — 1º ano … 9º ano | `fundamental` | `serie`    |
| `medio_total`                             | Ensino Médio — total                 | `medio`       | `etapa`    |
| `medio_1_serie` … `medio_4_serie`         | Ensino Médio — 1ª série … 4ª série   | `medio`       | `serie`    |

### Estado de cada taxa (`estado`)

Toda taxa vem como `{ "taxa_percentual": number | null, "estado": "..." }`:

| `estado`        | `taxa_percentual` | Significado                                                                        |
| --------------- | ----------------- | ---------------------------------------------------------------------------------- |
| `disponivel`    | número de 0 a 100 | Taxa publicada. **0,0 é um valor válido**.                                         |
| `nao_informado` | `null`            | O registro existe, mas o INEP publicou `--` para essa medida.                      |
| `sem_registro`  | `null`            | Não há registro para essa combinação de município, ano, dependência e localização. |

Nenhum dos dois estados sem taxa pode virar 0 nem ser interpolado.

## 3. Rotas

### 3.1 `GET /distorcao-idade-serie/filtros` (BE16)

Disponibilidade dos filtros, para montar os seletores das três telas.

```json
{
  "descricao": "filtros_distorcao_idade_serie",
  "data": {
    "municipios": [{ "co_municipio": 1501402, "no_municipio": "Belém" }],
    "anos": [2022, 2023, 2024, 2025],
    "dependencias": ["Total", "Pública", "Federal", "Estadual", "Municipal", "Privada"],
    "localizacoes": ["Total", "Urbana", "Rural"],
    "indicadores": [
      {
        "chave": "fundamental_total",
        "rotulo": "Ensino Fundamental — total",
        "etapa": "fundamental",
        "nivel": "etapa",
        "ordem": 1
      }
    ],
    "fonte": { "...": "ver seção 4" }
  }
}
```

Os municípios são os do recorte do SIE (hoje 22) que existem na base de distorção.

### 3.2 `GET /distorcao-idade-serie/municipios/{co_municipio}` (BE16 — visão geral, FE18)

| Parâmetro     | Tipo           | Padrão                |
| ------------- | -------------- | --------------------- |
| `ano`         | inteiro        | último ano disponível |
| `dependencia` | enum (seção 2) | `Total`               |
| `localizacao` | enum (seção 2) | `Total`               |

```json
{
  "descricao": "visao_geral_distorcao_idade_serie_municipio",
  "data": {
    "municipio": { "co_municipio": 1501402, "no_municipio": "Belém" },
    "filtros": { "ano": 2025, "dependencia": "Total", "localizacao": "Total" },
    "taxas": [
      { "indicador": "fundamental_total", "taxa_percentual": 21.4, "estado": "disponivel" },
      { "indicador": "medio_4_serie", "taxa_percentual": null, "estado": "sem_registro" }
    ],
    "fonte": { "...": "ver seção 4" },
    "metodologia": { "...": "ver seção 4" }
  }
}
```

`taxas` traz sempre as 17 medidas, na ordem do catálogo.

### 3.3 `GET /distorcao-idade-serie/municipios` (BE16 — comparação municipal no mesmo recorte)

Só se a REQ08 aprovar a comparação ou o mapa da visão geral. Mantém ano, dependência, localização e indicador iguais para todos os municípios.

| Parâmetro     | Tipo            | Padrão                |
| ------------- | --------------- | --------------------- |
| `ano`         | inteiro         | último ano disponível |
| `dependencia` | enum            | `Total`               |
| `localizacao` | enum            | `Total`               |
| `indicador`   | chave (seção 2) | obrigatório           |

```json
{
  "descricao": "distorcao_idade_serie_municipios",
  "data": {
    "filtros": {
      "ano": 2025,
      "dependencia": "Municipal",
      "localizacao": "Total",
      "indicador": "fundamental_anos_finais"
    },
    "municipios": [
      {
        "co_municipio": 1500107,
        "no_municipio": "Abaetetuba",
        "taxa_percentual": 31.2,
        "estado": "disponivel"
      }
    ],
    "fonte": { "...": "ver seção 4" },
    "metodologia": { "...": "ver seção 4" }
  }
}
```

### 3.4 `GET /distorcao-idade-serie/municipios/{co_municipio}/serie` (BE17 — análise temporal, FE19 e FE20)

| Parâmetro     | Tipo             | Padrão                                                                                     | Regra                                                             |
| ------------- | ---------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| `ano_inicio`  | inteiro          | primeiro ano disponível                                                                    | `ano_inicio <= ano_fim`                                           |
| `ano_fim`     | inteiro          | último ano disponível                                                                      | intervalo de **no mínimo 2 anos inclusivos** (2023–2024 é válido) |
| `dependencia` | enum             | `Total`                                                                                    | um valor                                                          |
| `localizacao` | enum             | `Total`                                                                                    | um valor                                                          |
| `indicadores` | chave, repetível | `fundamental_total`, `fundamental_anos_iniciais`, `fundamental_anos_finais`, `medio_total` | de 1 a 17, sem repetição                                          |

```json
{
  "descricao": "analise_temporal_distorcao_idade_serie_municipio",
  "data": {
    "municipio": { "co_municipio": 1501402, "no_municipio": "Belém" },
    "filtros": {
      "ano_inicio": 2022,
      "ano_fim": 2025,
      "dependencia": "Municipal",
      "localizacao": "Total",
      "indicadores": ["fundamental_anos_finais"]
    },
    "series": [
      {
        "indicador": "fundamental_anos_finais",
        "pontos": [
          { "ano": 2022, "taxa_percentual": 34.1, "estado": "disponivel" },
          { "ano": 2023, "taxa_percentual": null, "estado": "nao_informado" },
          { "ano": 2024, "taxa_percentual": 0.0, "estado": "disponivel" },
          { "ano": 2025, "taxa_percentual": 29.8, "estado": "disponivel" }
        ],
        "variacao": {
          "ano_inicial": 2022,
          "taxa_inicial": 34.1,
          "ano_final": 2025,
          "taxa_final": 29.8,
          "pontos_percentuais": -4.3,
          "situacao": "calculada",
          "motivo": null
        }
      }
    ],
    "fonte": { "...": "ver seção 4" },
    "metodologia": { "...": "ver seção 4" }
  }
}
```

Regras:

- `series` traz uma série por indicador pedido, na ordem do catálogo. Cada `pontos` tem todos os anos de `ano_inicio` a `ano_fim`.
- **Variação** = taxa de `ano_fim` − taxa de `ano_inicio`, em pontos percentuais, com a mesma precisão das taxas. Usa os extremos do intervalo pedido, não o ano mais próximo com dado.
- Se algum extremo não estiver `disponivel`: `pontos_percentuais: null`, `situacao: "indisponivel"` e `motivo` igual a `taxa_inicial_indisponivel`, `taxa_final_indisponivel` ou `ambas_indisponiveis`. `taxa_inicial` e `taxa_final` continuam vindo como `null` nesse caso.

## 4. Metadados comuns

```json
{
  "fonte": {
    "nome": "INEP — Indicadores Educacionais: Taxas de Distorção Idade-Série (municípios)",
    "url": "https://www.gov.br/inep/pt-br/areas-de-atuacao/pesquisas-estatisticas-e-indicadores/indicadores-educacionais",
    "anos_referencia": [2022, 2023, 2024, 2025],
    "data_carga": "AAAA-MM-DD"
  },
  "metodologia": {
    "versao": "distorcao-idade-serie-v1-provisoria",
    "homologada": false,
    "definicao": "Percentual de alunos com idade dois anos ou mais acima da recomendada para a série que cursam.",
    "precisao_casas_decimais": 1,
    "avisos": [
      "Taxas oficiais do INEP, apresentadas sem recálculo.",
      "Total e Pública são agregados oficiais do INEP, não médias das redes.",
      "A variação em pontos percentuais não indica causa nem qualidade da aprendizagem."
    ]
  }
}
```

`data_carga` atende a RF38 (data de atualização do dado). `precisao_casas_decimais` diz ao front quantas casas exibir.

## 5. Erros

| HTTP | `code`                     | Quando                                                                                                                                                       |
| ---- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 404  | `not_found`                | Município inexistente ou fora do recorte do SIE.                                                                                                             |
| 422  | `validation_error`         | Intervalo de 1 ano, `ano_inicio` > `ano_fim`, ano fora dos disponíveis, valor de `dependencia`, `localizacao` ou `indicadores` inválido, indicador repetido. |
| 503  | `warehouse_unavailable`    | Banco indisponível.                                                                                                                                          |
| 503  | `source_data_inconsistent` | Dados da fonte inconsistentes (ex.: taxa fora de 0–100, registro duplicado).                                                                                 |
| 500  | `internal_error`           | Falha inesperada.                                                                                                                                            |

- **Combinação sem registro não é erro:** a resposta é 200 e as taxas vêm com `estado: "sem_registro"`.
- Hoje o FastAPI devolve 422 como `{ "detail": ... }`. A proposta é devolver também `{ "code": "validation_error", "message": ... }`. O front trata os dois formatos.

## 6. Como o frontend usa

| Tela                       | Rotas                                                   |
| -------------------------- | ------------------------------------------------------- |
| FE18 — visão geral         | 3.1, 3.2 e, se aprovado, 3.3                            |
| FE19 — análise temporal    | 3.1 e 3.4                                               |
| FE20 — análise comparativa | 3.1 e 3.4, uma chamada por item comparado (no máximo 3) |

O FE20 não pede rota nova. Nos três modos (Município × Município, Rede × Rede e Urbana × Rural), o front chama a 3.4 uma vez por item, mudando só o município, a dependência ou a localização. A diferença em p.p. entre itens é calculada no front, apenas entre taxas `disponivel`, sem médias.

## 7. Pontos a confirmar

- **REQ08:** modos e limite de itens do FE20 (proposta: 3); indicadores padrão da análise temporal (proposta: os quatro de etapa); se haverá mapa ou comparação na visão geral (rota 3.3).
- **DAD09:** precisão oficial das taxas (proposta: 1 casa); significado de `--`; se existe medida de "não seriado"; cobertura dos 22 municípios nos quatro anos; combinações sem registro esperadas (ex.: Federal × Rural).
- **DAD10 / Backend:** correspondência entre colunas do INEP e as chaves da seção 2; origem de `data_carga`.
- **Backend:** se preferem servir os filtros por `GET /filtros?painel=distorcao-idade-serie` em vez da rota 3.1. O `/filtros` atual só tem quatro redes e duas localizações, sem `Total` e `Pública`. Se preferem devolver a diferença entre itens do FE20 já calculada.
