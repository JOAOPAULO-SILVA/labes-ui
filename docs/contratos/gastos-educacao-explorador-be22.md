# Explorador de despesas (FE25 e FE26) × BE22

Status: a BE22 (#117) foi mergeada na main do labes-api (PR #41). O contrato oficial está em `docs/gastos-educacao/BE22_COMPARACAO_MUNICIPAL.md` e em `app/schemas/gastos_comparacao.py`, no labes-api. Este documento registra só como o front consome a rota. A proposta que o front tinha feito antes da BE22 foi descartada.

## Rota consumida

```http
GET /gastos-educacao/comparacao-municipios?co_municipio_a=1504604&co_municipio_b=1502103&exercicio=2024&estagio=liquidada
```

- `co_municipio_a` é o município principal e `co_municipio_b`, o comparado.
- `estagio` é sempre `liquidada`. O card da FE25 pede começar pelas liquidadas e só mostrar os outros estágios depois da validação.
- Os tipos estão em `src/app/features/indicadores/models/gastos-explorador.contrato.ts`. Quando a rota entrar no `openapi.json` do front, eles dão lugar aos gerados por `npm run generate:api`.

## Como a tela usa a resposta

| Tela            | Uso                                                                                                                                                                                                                                             |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tabela (FE25)   | Uma chamada por exercício. Mostra as sete contas da resposta: a função 12 e as subfunções 361, 362, 364, 365, 366 e 367.                                                                                                                        |
| Medida          | `valor` lê `valor_municipal_brl` e `media_valor_brl`. `participacao` lê `participacao_municipal_percentual` e `media_participacao_percentual`.                                                                                                  |
| Média regional  | É a `referencia_regional` do município principal, que exclui o próprio principal. A do comparado não aparece.                                                                                                                                   |
| Média do SIE    | É a `referencia_sie` do principal, com denominador 22.                                                                                                                                                                                          |
| Pares da região | São os códigos de `municipios_considerados_valor`. Quando o `denominador_municipios` é maior, a tela informa quantos pares ficaram sem dado no exercício.                                                                                       |
| Evolução (FE26) | Uma chamada por exercício, de 2022 a 2025, e a série pega a conta escolhida em cada resposta. A facade guarda as respostas, então trocar a linha ou a medida não consulta de novo. Se qualquer exercício falhar, a série inteira mostra o erro. |
| Estados         | `declarado` tem valor, e zero continua zero. Os demais estados explicam a ausência e nunca viram zero. Na participação, `disponivel` equivale a `declarado`.                                                                                    |

## Flag

`gastosExploradorFicticio` está `false` nos três environments: a tela consome a BE22 de verdade, inclusive no Vercel, para que um problema na rota publicada apareça como erro na tela em vez de ficar escondido pelos dados simulados.

Pontos de atenção:

- A rota depende da visão `silver.v_gasto_educacao_estagios`, da DAD16. O deploy da API não a cria. Sem a visão, a rota responde 503 e a tela mostra o estado de erro.
- A rota ainda não foi conferida no Render. Para conferir: `curl "https://labes-api-olw6.onrender.com/gastos-educacao/comparacao-municipios?co_municipio_a=1504604&co_municipio_b=1502103&exercicio=2024&estagio=liquidada"`. Mocajuba, 12.361, deve vir com R$ 68.799.916,83, 84,60% e média regional de R$ 145.951.631,99.
- As prévias do Vercel não passam no CORS do back; o erro nelas não indica problema na rota.

Para voltar aos dados simulados (formato da BE22, matriz da DAD16 em `docs/gastos-educacao/matriz_cobertura_dad16.csv`), basta passar a flag para `true`.

## Pontos em aberto com o back

1. **Série temporal:** a BE22 não tem rota de série. A FE26 faz quatro chamadas, o que funciona, mas uma rota de série com a mesma regra evitaria isso.
2. **Outros estágios:** empenhada e paga já estão na rota. A tela só vai mostrá-los depois da validação dos dados (card da FE25).
3. **Valor por habitante (DAD17/BE25):** está na branch `feature/DAD17-gastos-por-habitante` e ainda não foi mergeado. Quando entrar, vira uma terceira medida.
4. **Despesas negativas:** o QA16 (#130) perguntou se valores negativos devem ser aceitos. A tela mostra um valor negativo com o sinal e sem barra, mas a regra depende de Dados.
