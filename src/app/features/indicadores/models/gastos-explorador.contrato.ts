/**
 * BE22 (Taiga #117): consulta comparativa de despesas educacionais. **PROPOSTA do front, ainda
 * não publicada no labes-api.** Rotas, regras e pontos a confirmar estão em
 * `docs/contratos/gastos-educacao-explorador-be22.md`. Quando a BE22 entrar no OpenAPI, estes
 * tipos dão lugar aos gerados em `core/api` (como aconteceu com a BE20 e a BE21) e só o mapper
 * precisa acompanhar.
 *
 * Segue as convenções da BE19, da BE20 e da DAD15: envelope `{ descricao, data }`, município
 * pelo código IBGE, decimais em string com duas casas e `null` para indisponível (nunca zero).
 */

/** `valor`: R$ nominais. `participacao`: % da subfunção no total oficial da função 12. */
export type MedidaExploradorDto = 'valor' | 'participacao';

/**
 * Estado de uma célula municipal. Só `declarado` traz valor (inclusive zero). Os quatro
 * primeiros vêm da DCA (DAD13/DAD16); os três últimos só existem na medida `participacao`
 * (DAD15, `estado_percentual_municipal`).
 */
export type DisponibilidadeExploradorDto =
  | 'declarado'
  | 'sem_linha'
  | 'sem_valor'
  | 'anexo_sem_linhas'
  | 'sem_registro'
  | 'estagio_indisponivel'
  | 'total_ausente'
  | 'total_nao_positivo'
  | 'nao_aplicavel';

/** Estado de uma média de referência (DAD15, `estado_regional_*`). */
export type EstadoReferenciaExploradorDto =
  | 'completa'
  | 'parcial'
  | 'par_unico_baixa_cobertura'
  | 'sem_pares_territoriais'
  | 'sem_pares_com_dados_validos'
  | 'nao_aplicavel';

export interface MunicipioExploradorDto {
  co_municipio: number;
  no_municipio: string;
}

export interface ValorMunicipioExploradorDto {
  co_municipio: number;
  /** R$ com duas casas (`"81320923.06"`) ou percentual de 0 a 100 (`"84.60"`); `null` sem valor. */
  valor: string | null;
  disponibilidade: DisponibilidadeExploradorDto;
}

export interface MediaReferenciaExploradorDto {
  /** Média simples na unidade da medida; `null` quando não há municípios com dado. */
  valor: string | null;
  estado: EstadoReferenciaExploradorDto;
  /** Códigos IBGE dos municípios cujo valor entrou na média (o denominador). */
  municipios_considerados: number[];
  /** Tamanho do grupo: pares possíveis na região (sem o principal) ou os municípios do SIE. */
  municipios_possiveis: number;
}

/** Uma conta da DCA com os quatro valores comparados, no mesmo ano, estágio e recorte. */
export interface LinhaExploradorDto {
  /** `"12"`, `"12.361"`, ... Novas subfunções (DAD16) entram como novas linhas. */
  conta: string;
  nome: string;
  /** Conta agregadora (`"12"` para as subfunções); `null` na função. */
  conta_pai: string | null;
  /** Na ordem `[principal, comparado]`. */
  municipios: ValorMunicipioExploradorDto[];
  /** Demais municípios do SIE na região imediata do principal (exclui o principal). */
  media_regional: MediaReferenciaExploradorDto;
  /** Todos os municípios do SIE com informação válida, inclusive os dois selecionados. */
  media_sie: MediaReferenciaExploradorDto;
}

export interface RegiaoImediataExploradorDto {
  co_regiao_imediata: string;
  no_regiao_imediata: string;
  /** Demais municípios do SIE na região do principal, em ordem crescente de código. */
  pares_possiveis: number[];
}

export interface FonteExploradorDto {
  nome: string;
  anexo: string;
  /** `liquidada` por enquanto; `empenhada` e `paga` entram depois da validação da DAD16. */
  estagio: string;
  recorte_contabil: string;
  /** AAAA-MM-DD da carga mais recente usada na resposta, ou `null`. */
  data_carga: string | null;
}

interface ContextoExploradorDto {
  municipio_principal: MunicipioExploradorDto;
  municipio_comparado: MunicipioExploradorDto;
  regiao_imediata: RegiaoImediataExploradorDto;
  /** Total de municípios do SIE (denominador da média do SIE). */
  municipios_sie: number;
  fonte: FonteExploradorDto;
  unidade: 'BRL' | 'percentual';
}

/** `GET /gastos-educacao/municipios/{co_municipio}/comparativo` (FE25). */
export interface ExploradorGastosResponseDto {
  descricao: 'comparativo_gastos_educacao';
  data: ContextoExploradorDto & {
    filtros: { ano: number; medida: MedidaExploradorDto };
    /** Função 12 seguida das subfunções, na ordem de exibição. */
    linhas: LinhaExploradorDto[];
  };
}

export interface ParametrosExploradorGastos {
  co_municipio: number;
  co_municipio_comparado: number;
  ano: number;
  medida: MedidaExploradorDto;
}

/** Um exercício da série: mesma estrutura de célula da tabela. */
export interface PontoSerieExploradorDto {
  ano: number;
  municipios: ValorMunicipioExploradorDto[];
  media_regional: MediaReferenciaExploradorDto;
  media_sie: MediaReferenciaExploradorDto;
}

/** `GET /gastos-educacao/municipios/{co_municipio}/comparativo/serie-temporal` (FE26). */
export interface SerieExploradorGastosResponseDto {
  descricao: 'serie_comparativo_gastos_educacao';
  data: ContextoExploradorDto & {
    filtros: { conta: string; medida: MedidaExploradorDto; ano_inicio: number; ano_fim: number };
    classificacao: { conta: string; nome: string };
    /** Todos os anos do intervalo, em ordem crescente, inclusive os sem valor. */
    pontos: PontoSerieExploradorDto[];
  };
}

export interface ParametrosSerieExploradorGastos {
  co_municipio: number;
  co_municipio_comparado: number;
  conta: string;
  medida: MedidaExploradorDto;
  ano_inicio: number;
  ano_fim: number;
}
