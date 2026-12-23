# Proposta de contrato: análise temporal de Acessibilidade (BE23) e Conectividade (BE24)

**Situação:** proposta v0 do front, 23/12/2026. A BE23 e a BE24 ainda não têm branch nem contrato no `labes-api`, e o levantamento #107 ainda está aberto. Até as rotas serem publicadas, o front (FE27 a FE30) usa dados simulados neste formato e avisa na tela (`acessibilidadeTemporalFicticia: true` e `conectividadeTemporalFicticia: true` nos três environments).

**Cards:**

- Acessibilidade (US #108): BE23 #120 (Amanda), FE27 #121 (Gustavo), FE28 #122 (João).
- Conectividade (H5 #111): BE24 #123 (Amanda), FE29 #124 (João), FE30 #125 (Gustavo).
- Levantamento: #107 (indicadores, unidades, denominadores e primeiro recorte).

**Insumos:**

- BE13 (comparação Escola × Município) e BE15 (visão Município) da infraestrutura, já publicadas;
- campos que as rotas `/acessibilidade` e `/conectividade` já expõem (`gold.fato_acessibilidade` e `gold.fato_conectividade`).

**No front:**

- fonte dos dados e flag em `src/app/features/indicadores/facades/analise-temporal-area.facade.ts`. Com a flag em `false`, `AnaliseTemporalAreaApiFacade` já chama as rotas abaixo;
- dados simulados em `mocks/analise-temporal-area.mock.ts`;
- indicadores, rótulos e textos de cada área em `utils/area-analise-temporal.ts`.

## 1. Convenções (as mesmas da BE13 e da BE15)

- Mesmas sub-rotas da infraestrutura, com o prefixo da área (`/acessibilidade` ou `/conectividade`).
- Resposta de sucesso no envelope `{ "descricao": "<identificador>", "data": { ... } }`.
- Erro no formato `{ "code": "<código estável>", "message": "<texto legível>" }`, com os códigos da BE13 (seção 5).
- Escola identificada pelo INEP (`co_entidade`); município, pelo código IBGE de 7 dígitos.
- Percentuais de 0 a 100, como número com até duas casas, como na BE13 e na BE15.
- `null` indica ausência de informação. Nunca zero. Zero é zero declarado: há respostas válidas e nenhuma escola (ou nenhum indicador) tem o recurso.
- `rede_ensino` é opcional e repetível (`Federal`, `Estadual`, `Municipal`, `Privada`).
- `ano_inicio` e `ano_fim` cobrem pelo menos dois anos, como na BE13.
- `indicadores` é repetível.
- A série traz um ponto por ano disponível no intervalo, em ordem crescente, inclusive os anos sem dados da escola.

## 2. Rotas

### 2.1 `GET /{area}/analise-temporal/escolas/{co_entidade}/comparacao-municipio` (FE27, FE29)

A BE13 com um parâmetro a mais: `indicadores`. FE27 e FE29 pedem a seleção dos recursos ou métricas também na visão da escola.

| Parâmetro               | Obrigatório | Descrição                                                                                                                 |
| ----------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------- |
| `co_entidade` (caminho) | sim         | INEP da escola.                                                                                                           |
| `rede_ensino`           | não         | Rede das escolas de referência. A escola consultada continua como alvo.                                                   |
| `ano_inicio`, `ano_fim` | não         | Padrão: 2022 e 2025.                                                                                                      |
| `indicadores`           | não         | Restringe o índice da escola e a referência a esses indicadores. Ausente: todos os da área. Indicador de outra área: 422. |

**Grupo de referência (critério 1 da BE23 e da BE24):** as demais escolas elegíveis **da mesma rede** no mesmo município, sem a escola selecionada. O front já manda em `rede_ensino` a rede da escola escolhida. O usuário pode limpar o filtro para comparar com todas as redes.

Exemplo (dados simulados, acessibilidade, dois indicadores, 2023 e 2024):

```json
{
  "descricao": "comparacao_acessibilidade_escola_municipio",
  "data": {
    "filtros": { "rede_ensino": ["Municipal"], "ano_inicio": 2023, "ano_fim": 2024 },
    "escola": { "co_entidade": 15012345, "no_entidade": "EMEF Exemplo" },
    "municipio": { "co_municipio": 1501402, "no_municipio": "Belém" },
    "metodologia": {
      "versao": "acessibilidade-v1",
      "homologada": false,
      "anos": [2023, 2024],
      "indicadores": ["in_acessibilidade_rampas", "in_acessibilidade_elevador"],
      "total_indicadores": 2,
      "cobertura_minima_percentual": null,
      "observacao": "…",
      "avisos": []
    },
    "serie": [
      {
        "ano": 2024,
        "situacao": "disponivel",
        "indice_escola_percentual": 100,
        "media_municipal_percentual": 30.68,
        "diferenca_pontos_percentuais": 69.32,
        "quantidade_indicadores_presentes": 1,
        "quantidade_indicadores_validos": 1,
        "total_indicadores": 2,
        "cobertura_indicadores_percentual": 50,
        "quantidade_pares_validos": 12,
        "denominador_pares": 13,
        "cobertura_pares_percentual": 92.31,
        "municipio_referencia": { "co_municipio": 1501402, "no_municipio": "Belém" },
        "registro_historico_disponivel": true,
        "cobertura_indicadores_reduzida": true,
        "composicao_escola": { "in_acessibilidade_rampas": 1, "in_acessibilidade_elevador": null },
        "composicao_municipal": {
          "in_acessibilidade_rampas": {
            "quantidade_presentes": 4,
            "quantidade_validos": 11,
            "quantidade_sem_dados": 2,
            "quantidade_escolas_referencia": 13,
            "percentual_presentes": 36.36,
            "cobertura_percentual": 84.62
          },
          "in_acessibilidade_elevador": { "…": "mesmos campos" }
        }
      }
    ]
  }
}
```

Na composição da escola, `1` é "possui", `0` é "não possui" e `null` é "sem resposta".

### 2.2 `GET /{area}/analise-temporal/municipios/{co_municipio}` (FE28, FE30)

Igual à BE15: `rede_ensino` (opcional), `ano_inicio`, `ano_fim` e `indicadores` (obrigatório, no mínimo 1). Cada ponto da série traz:

- `quantidade_escolas`: escolas elegíveis, o denominador;
- `quantidade_escolas_com_informacao` e `quantidade_escolas_sem_dados`;
- `cobertura_media_percentual`;
- por indicador: presentes, válidos, sem dados, percentual e cobertura.

Exemplo (dados simulados, conectividade; 2023 simula `sem_dados`):

```json
{
  "descricao": "visao_temporal_municipio_conectividade",
  "data": {
    "filtros": {
      "rede_ensino": ["Municipal"],
      "ano_inicio": 2023,
      "ano_fim": 2024,
      "indicadores": ["in_internet", "in_tablet_aluno"]
    },
    "municipio": { "co_municipio": 1501402, "no_municipio": "Belém" },
    "metodologia": {
      "versao": "conectividade-municipio-v1",
      "homologada": false,
      "formula": "media_simples_indices_escolares",
      "avisos": []
    },
    "serie": [
      {
        "ano": 2023,
        "situacao": "sem_dados",
        "cobertura_media_percentual": null,
        "quantidade_escolas": 6,
        "quantidade_escolas_com_informacao": 0,
        "quantidade_escolas_sem_dados": 6,
        "indicadores": {}
      },
      {
        "ano": 2024,
        "situacao": "com_dados",
        "cobertura_media_percentual": 40,
        "quantidade_escolas": 5,
        "quantidade_escolas_com_informacao": 5,
        "quantidade_escolas_sem_dados": 0,
        "indicadores": {
          "in_internet": {
            "quantidade_presentes": 1,
            "quantidade_validos": 5,
            "quantidade_sem_dados": 0,
            "percentual_presentes": 20,
            "cobertura_percentual": 100
          },
          "in_tablet_aluno": { "…": "mesmos campos" }
        }
      }
    ]
  }
}
```

## 3. Indicadores (provisórios até o #107)

Por decisão do front para a prévia, o índice usa **só os indicadores sim/não, com o mesmo peso**, como na infraestrutura. Os nomes são os campos que a API já expõe.

| Área                | Indicadores no índice                                                                                                                                                                                                                                                                                              | Fora do índice (a definir no #107)                                                                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Acessibilidade (10) | `in_acessibilidade_rampas`, `in_acessibilidade_corrimao`, `in_acessibilidade_elevador`, `in_acessibilidade_pisos_tateis`, `in_acessibilidade_vao_livre`, `in_acessibilidade_sinal_tatil`, `in_acessibilidade_sinal_sonoro`, `in_acessibilidade_sinal_visual`, `in_sala_atendimento_especial`, `in_reserva_pcd`     | `in_acessibilidade_inexistente`: é o complemento dos demais e contaria em dobro. `tp_aee`: categoria. Quantidades: `qt_salas_utilizadas_acessiveis`, `qt_prof_assist_social`, `qt_prof_psicologo`. |
| Conectividade (13)  | `in_internet`, `in_internet_alunos`, `in_internet_administrativo`, `in_internet_aprendizagem`, `in_internet_comunidade`, `in_banda_larga`, `in_acesso_internet_computador`, `in_aces_internet_disp_pessoais`, `in_computador`, `in_desktop_aluno`, `in_comp_portatil_aluno`, `in_tablet_aluno`, `in_redes_sociais` | `tp_rede_local`: categoria. Quantidades: `qt_desktop_aluno`, `qt_comp_portatil_aluno`, `qt_tablet_aluno`.                                                                                          |

**Quantidades e categorias.** A BE23 pede tratá-las "conforme a metodologia própria". A BE24 pede para não apresentar a contagem de tablets ou computadores como percentual. A proposta é um bloco separado do índice em cada ponto:

- quantidades com a unidade, por exemplo: `"quantidades": { "qt_tablet_aluno": { "valor": 12, "unidade": "equipamentos" } }`. No município, a soma e a média por escola com informação;
- categorias como distribuição, por exemplo: `"categorias": { "tp_rede_local": { "<código>": 4, "<código>": 1 } }`.

O front mostra esses blocos num painel próprio quando o formato for fechado. As "salas acessíveis", citadas no critério 1 da FE27, são `qt_salas_utilizadas_acessiveis`: uma quantidade, que por isso não entra no índice sim/não da prévia.

## 4. Regras de cálculo (as da BE13 e da BE15)

- Sim = 1 e não = 0. Sem informação fica fora do cálculo. Todos os indicadores têm o mesmo peso.
- Índice da escola: 100 × presentes ÷ válidos, só com os indicadores pedidos.
- Referência: média simples dos índices das demais escolas elegíveis da mesma rede e município, sem a escola selecionada. O mock aproxima essa média pela média dos percentuais por indicador; a API deve usar a regra da BE13.
- `cobertura_indicadores_reduzida` e `cobertura_pares_percentual` seguem a BE13.
- Visão Município: média simples dos índices escolares (`media_simples_indices_escolares`), como na BE15.

### Estados

| Visão     | `situacao`            | Significado                                                               |
| --------- | --------------------- | ------------------------------------------------------------------------- |
| Escola    | `disponivel`          | Escola e referência com dados.                                            |
| Escola    | `escola_sem_dados`    | Escola sem registro ou sem resposta válida no ano (lacuna, não zero).     |
| Escola    | `sem_pares_municipio` | Nenhuma outra escola elegível da rede no município.                       |
| Escola    | `sem_pares_validos`   | Há pares, mas nenhum com informação válida.                               |
| Município | `com_dados`           | Cobertura calculada.                                                      |
| Município | `sem_dados`           | Há escolas elegíveis, mas nenhuma com informação nos indicadores pedidos. |
| Município | `denominador_zero`    | Nenhuma escola elegível no recorte. Não é cobertura de 0%.                |

## 5. Erros (os da BE13)

| HTTP | `code`                                         | Quando                                                                      |
| ---- | ---------------------------------------------- | --------------------------------------------------------------------------- |
| 404  | `not_found`                                    | Escola ou município fora do recorte do SIE.                                 |
| 422  | `validation_error`                             | Intervalo com menos de dois anos, rede inválida ou indicador de outra área. |
| 503  | `warehouse_unavailable`                        | Banco ou warehouse indisponível.                                            |
| 500  | `source_data_inconsistent` ou `internal_error` | Dados inconsistentes ou falha inesperada.                                   |

## 6. Conferência sugerida (critério 3 da BE23 e da BE24)

A tela simula estes casos, que podem virar amostras de QA com dados reais:

| Caso                    | Simulação no front                                                                              | O que a tela mostra                                               |
| ----------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Dois exercícios válidos | Qualquer escola ou município fora dos casos abaixo                                              | Série, composição e cobertura por ano.                            |
| Zero declarado          | Cametá: nenhuma escola com elevador (acessibilidade) ou tablet para alunos (conectividade)      | 0% com respostas válidas, distinto de "sem informação".           |
| Informação ausente      | INEP múltiplo de 11: sem registro em 2024; município com código múltiplo de 7: 2023 `sem_dados` | Lacuna na linha e "Sem dados" na composição.                      |
| Baixa cobertura         | INEP múltiplo de 13                                                                             | Aviso de cobertura reduzida.                                      |
| Ausência de pares       | Rede Federal                                                                                    | Referência vazia ("sem pares") e `denominador_zero` no município. |
| Falha da consulta       | Breves                                                                                          | Erro com "Tentar novamente".                                      |

## 7. Pontos a confirmar com o back, Dados e Requisitos

1. **Indicadores (#107):** confirmar as listas da seção 3, inclusive a exclusão de `in_acessibilidade_inexistente` e a entrada de `in_redes_sociais` ("usos da rede").
2. **Quantidades e categorias:** formato do bloco separado e unidades, em especial as salas acessíveis (FE27) e os equipamentos (BE24).
3. **`indicadores` na comparação da escola:** é novo em relação à BE13. Sem ele, a FE27 e a FE29 não conseguem filtrar recursos e métricas.
4. **Referência da mesma rede:** com `rede_ensino` vazio, a API compara com todas as redes, como na BE13, ou já usa a rede da escola? O front envia a rede da escola por padrão.
5. **PIBID:** a BE23 cita o filtro "quando aplicável". Hoje o front mantém o PIBID só no Panorama do Pará. Um parâmetro `pibid` nas duas rotas resolveria.
6. **Elegibilidade:** quais escolas entram no denominador (ativas no ano, mesmas regras da infraestrutura?).
7. **Pesos:** confirmar o mesmo peso para todos os indicadores, como na infraestrutura.

## 8. Quando a BE23 e a BE24 forem publicadas

1. Conferir no Render com `curl` pelo menos dois exercícios, os casos da seção 6 e o CORS para o domínio do Vercel.
2. Passar `acessibilidadeTemporalFicticia` e `conectividadeTemporalFicticia` para `false` nos três `environment*.ts`. A facade já chama as rotas, e o aviso de prévia some sozinho.
3. Copiar o `openapi.json` publicado, rodar `npm run generate:api` e trocar as chamadas diretas do `HttpClient` pelas funções geradas, se o formato final for o da BE13 e da BE15.
4. Se o formato mudar, ajustar a facade e os mappers, e atualizar este documento.
