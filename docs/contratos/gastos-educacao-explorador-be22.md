# Proposta de contrato: explorador de despesas educacionais (BE22)

**Situação:** proposta v0 do front, 23/12/2026. A BE22 ainda não tem branch nem contrato no `labes-api`. Até ela ser publicada, o front (FE25 e FE26) usa dados simulados neste formato e avisa na tela (`gastosExploradorFicticio: true` nos três environments).

**Cards:** H4 #110. BE22 #117 (Amanda), FE25 #118 (Gustavo), FE26 #119 (João).

**Insumos:**

- BE19 #99 (consulta anual) e BE20 #104 (série temporal), já publicadas;
- DAD15 #114 (média regional) e DAD16 #127 (estágios e subfunções).

**No front:**

- tipos em `src/app/features/indicadores/models/gastos-explorador.contrato.ts`;
- dados simulados em `mocks/gastos-explorador.mock.ts`;
- valores da auditoria da DAD15 em `mocks/despesas-liquidadas-dad15.mock.ts`.

## 1. Convenções (as mesmas da BE19, BE20 e BE21)

- Prefixo `/gastos-educacao` e tag `gastos-educacao`.
- Resposta de sucesso no envelope `{ "descricao": "<identificador>", "data": { ... } }`.
- Erro no formato `{ "code": "<código estável>", "message": "<texto legível>" }`. O 422 de validação segue o padrão do FastAPI, com `detail`.
- Município identificado pelo código IBGE de 7 dígitos.
- Valores e médias em decimal como **string com duas casas**:
  - reais: `"81320923.06"`;
  - percentual de 0 a 100: `"84.60"`.
- `null` indica indisponibilidade. Nunca zero.
- Regra contábil da #97: DCA/Siconfi, Anexo I-E, despesas liquidadas, exceto intraorçamentárias, em reais nominais. Todas as colunas usam o mesmo ano, estágio e recorte.
- A série traz **todos os anos do intervalo**, em ordem crescente, inclusive os sem valor.

## 2. Rotas

As duas rotas ampliam as rotas por município que já existem: `/municipios/{co_municipio}` (BE19) e `/municipios/{co_municipio}/serie-temporal` (BE20). O município do caminho é o **principal**: é ele que define a região da média regional.

### 2.1 `GET /gastos-educacao/municipios/{co_municipio}/comparativo` (FE25)

| Parâmetro                | Obrigatório | Valores                                                     |
| ------------------------ | ----------- | ----------------------------------------------------------- |
| `co_municipio_comparado` | sim         | Código IBGE de outro município do SIE.                      |
| `ano`                    | sim         | 2022 a 2025.                                                |
| `medida`                 | sim         | `valor` (R$ nominais) ou `participacao` (% do total da 12). |

Exemplo: Mocajuba × Cametá, 2024, `participacao`. Os valores são os da DAD15. A tabela completa tem as linhas 12, 12.361, 12.362 e 12.364, e a lista do SIE foi encurtada aqui (na resposta vêm os 22 códigos).

```json
{
  "descricao": "comparativo_gastos_educacao",
  "data": {
    "municipio_principal": { "co_municipio": 1504604, "no_municipio": "Mocajuba" },
    "municipio_comparado": { "co_municipio": 1502103, "no_municipio": "Cametá" },
    "regiao_imediata": {
      "co_regiao_imediata": "150002",
      "no_regiao_imediata": "Cametá",
      "pares_possiveis": [1502103, 1504000, 1505205]
    },
    "municipios_sie": 22,
    "fonte": {
      "nome": "DCA/Siconfi",
      "anexo": "I-E",
      "estagio": "liquidada",
      "recorte_contabil": "exceto_intraorcamentarias",
      "data_carga": "2026-12-15"
    },
    "unidade": "percentual",
    "filtros": { "ano": 2024, "medida": "participacao" },
    "linhas": [
      {
        "conta": "12",
        "nome": "Educação",
        "conta_pai": null,
        "municipios": [
          { "co_municipio": 1504604, "valor": null, "disponibilidade": "nao_aplicavel" },
          { "co_municipio": 1502103, "valor": null, "disponibilidade": "nao_aplicavel" }
        ],
        "media_regional": {
          "valor": null,
          "estado": "nao_aplicavel",
          "municipios_considerados": [],
          "municipios_possiveis": 3
        },
        "media_sie": {
          "valor": null,
          "estado": "nao_aplicavel",
          "municipios_considerados": [],
          "municipios_possiveis": 22
        }
      },
      {
        "conta": "12.361",
        "nome": "Ensino Fundamental",
        "conta_pai": "12",
        "municipios": [
          { "co_municipio": 1504604, "valor": "84.60", "disponibilidade": "declarado" },
          { "co_municipio": 1502103, "valor": "87.39", "disponibilidade": "declarado" }
        ],
        "media_regional": {
          "valor": "75.99",
          "estado": "completa",
          "municipios_considerados": [1502103, 1504000, 1505205],
          "municipios_possiveis": 3
        },
        "media_sie": {
          "valor": "74.36",
          "estado": "completa",
          "municipios_considerados": [1500107, 1500206, 1500602],
          "municipios_possiveis": 22
        }
      }
    ]
  }
}
```

- `linhas` vem na ordem de exibição. `conta_pai` monta a hierarquia: o front expande e recolhe a agregadora e mostra qualquer linha nova (por exemplo 12.365, 12.366 e 12.367 da DAD16) sem mudar de código.
- `municipios` vem sempre na ordem `[principal, comparado]`. O front também localiza cada célula pelo `co_municipio`.
- `unidade` acompanha a medida: `BRL` ou `percentual`.

### 2.2 `GET /gastos-educacao/municipios/{co_municipio}/comparativo/serie-temporal` (FE26)

| Parâmetro                | Obrigatório | Valores                                         |
| ------------------------ | ----------- | ----------------------------------------------- |
| `co_municipio_comparado` | sim         | Como na 2.1.                                    |
| `conta`                  | sim         | `12`, `12.361`, `12.362` ou `12.364`.           |
| `medida`                 | sim         | `valor` ou `participacao`.                      |
| `ano_inicio`, `ano_fim`  | sim         | 2022 a 2025, com `ano_fim > ano_inicio` (BE20). |

Mesmo contexto da 2.1 (`municipio_principal`, `municipio_comparado`, `regiao_imediata`, `municipios_sie`, `fonte`, `unidade`), mais:

```json
{
  "descricao": "serie_comparativo_gastos_educacao",
  "data": {
    "filtros": { "conta": "12.361", "medida": "valor", "ano_inicio": 2022, "ano_fim": 2025 },
    "classificacao": { "conta": "12.361", "nome": "Ensino Fundamental" },
    "pontos": [
      {
        "ano": 2025,
        "municipios": [
          { "co_municipio": 1504604, "valor": null, "disponibilidade": "anexo_sem_linhas" },
          { "co_municipio": 1502103, "valor": "207476462.97", "disponibilidade": "declarado" }
        ],
        "media_regional": {
          "valor": "111995761.10",
          "estado": "completa",
          "municipios_considerados": [1502103, 1504000, 1505205],
          "municipios_possiveis": 3
        },
        "media_sie": {
          "valor": "168439410.18",
          "estado": "parcial",
          "municipios_considerados": [1500107, 1500602, 1500800],
          "municipios_possiveis": 22
        }
      }
    ]
  }
}
```

Cada ponto tem a mesma estrutura de célula da tabela. Os pares válidos podem mudar de um ano para o outro, como a DAD15 avisa.

## 3. Regras de cálculo (DAD15 e card #117)

- **Média regional:** os demais municípios do SIE na região imediata do principal (Divisão Regional do IBGE de 2017). Só o principal fica de fora.
- **Média do SIE:** todos os municípios do SIE com informação válida, inclusive os dois selecionados.
- **Média simples:** soma dos valores declarados dividida pelo número de municípios com valor. Zero declarado entra na média. Ausência fica fora do denominador.
- **Participação:** `100 × subfunção / total da função 12` do mesmo município, ano, estágio e recorte, só com total positivo. A média percentual é a média das participações de cada município, e não a razão entre somas.
- **Função 12:** a participação não se aplica (`nao_aplicavel`).
- **Arredondamento:** só na saída, com duas casas e empates para longe de zero. As contas usam centavos inteiros (`Decimal` e `Fraction`, como na DAD15).
- **Denominadores:** `municipios_considerados` lista quem entrou na média e `municipios_possiveis` dá o tamanho do grupo. O front mostra, por exemplo, "3 de 3 municípios com dado".

### Estados

| `disponibilidade` (célula municipal) | Significado                                               |
| ------------------------------------ | --------------------------------------------------------- |
| `declarado`                          | Valor disponível. `"0.00"` é zero declarado.              |
| `sem_linha`                          | Conta sem linha no anexo do exercício.                    |
| `sem_valor`                          | Linha existente com valor em branco.                      |
| `anexo_sem_linhas`                   | Anexo do exercício sem linhas (Acará e Mocajuba em 2025). |
| `sem_registro`                       | Sem registro na carga.                                    |
| `estagio_indisponivel`               | Estágio sem coluna para a conta (DAD16).                  |
| `total_ausente`                      | Participação: total da função 12 ausente.                 |
| `total_nao_positivo`                 | Participação: total da função 12 zero ou negativo.        |
| `nao_aplicavel`                      | Participação da própria função 12.                        |

| `estado` (média)              | Significado                                                         |
| ----------------------------- | ------------------------------------------------------------------- |
| `completa`                    | Todos os municípios do grupo têm valor.                             |
| `parcial`                     | Parte do grupo tem valor.                                           |
| `par_unico_baixa_cobertura`   | Só um município tem valor. Esse valor vira a referência, com aviso. |
| `sem_pares_territoriais`      | Não há outro município do SIE na região (`valor: null`).            |
| `sem_pares_com_dados_validos` | Há grupo, mas ninguém tem valor (`valor: null`).                    |
| `nao_aplicavel`               | Participação da função 12.                                          |

## 4. Erros

| Situação                                                              | Status | Corpo                                                                   |
| --------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------- |
| Município fora do recorte do SIE                                      | 404    | `{"code": "not_found", "message": "Município fora do recorte do SIE."}` |
| Mesmo município duas vezes, ano, medida, conta ou intervalo inválidos | 422    | `{"detail": ...}`                                                       |
| Falha ao consultar o warehouse                                        | 503    | `{"code": "warehouse_unavailable", "message": ...}`                     |

O front trata 503, 500 e falha de rede como recuperáveis e oferece "Tentar novamente". Em erro, limpa os valores anteriores.

## 5. Conferência sugerida (critério 3 da #117)

Mocajuba, 2024, conta 12.361, mesmos números da homologação da DAD15:

| Campo                   | Valor esperado                                         |
| ----------------------- | ------------------------------------------------------ |
| Valor municipal         | `"68799916.83"`                                        |
| Participação municipal  | `"84.60"`                                              |
| Média regional (R$)     | `"145951631.99"`, 3 de 3                               |
| Média regional (%)      | `"75.99"` (Cametá, Limoeiro do Ajuru e Oeiras do Pará) |
| Belém 2024, 12.362 (%)  | `"8.26"`, `par_unico_baixa_cobertura` (só Tomé-Açu)    |
| Cametá 2025, 12.361 (%) | `"63.83"`, `parcial` (2 de 3)                          |

O mock do front reproduz as 352 médias regionais e participações de `docs/gastos-educacao/medias_regionais.csv` (conferido em 23/12/2026).

## 6. Pontos a confirmar com o back e com Dados

1. **Comparado na mesma região do principal.** Nesta proposta ele entra na média regional, porque a DAD15 só exclui o principal. Se a média deve excluir os dois, o front só muda o texto do grupo.
2. **Média do SIE com os selecionados.** O card diz "todos os municípios com informação válida". A proposta inclui os dois.
3. **Série própria ou BE20 com referências.** A FE26 pede para reaproveitar a série da #104. A proposta mantém uma rota da BE22 para trazer municípios e médias numa só resposta, com as mesmas regras e o mesmo recorte. Internamente ela pode reutilizar a BE20. Se o back preferir estender a BE20, o front adapta só o mapper.
4. **Estágios e novas subfunções (DAD16).** Sugestão: um parâmetro opcional `estagio` (padrão `liquidada`) e as contas 12.365, 12.366 e 12.367 como linhas novas, só depois da validação. O card FE25 pede para começar com despesas liquidadas.
5. **R$ por habitante (DAD17/BE25).** Pode entrar como uma terceira `medida` (`valor_por_habitante`) quando a base for validada.
6. **`data_carga`.** A proposta traz uma data por resposta, a da carga mais recente usada. A BE20 traz uma por ponto. Escolher a que for mais fácil de manter.

## 7. Quando a BE22 for publicada

1. Copiar o `openapi.json` do back para a raiz do front e rodar `npm run generate:api`.
2. Trocar os tipos de `gastos-explorador.contrato.ts` pelos gerados e ajustar `mappers/gastos-explorador.mapper.ts` se algum nome mudar. Os testes do mapper e da página apontam o que quebrou.
3. Passar `gastosExploradorFicticio` para `false` nos três environments.
4. Conferir as duas rotas no Render com `curl` antes de publicar no Vercel. As prévias do Vercel não passam no CORS.
