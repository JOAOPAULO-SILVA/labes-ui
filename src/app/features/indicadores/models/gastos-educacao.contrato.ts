/**
 * Contrato preliminar da BE19 (Taiga #99), na branch `feature/SIE-99-consulta-anual-gastos-educacao`
 * do labes-api (`BE99_CONTRATO_CONSULTA_ANUAL.md` e `app/schemas/gastos_educacao.py`).
 *
 * Enquanto a rota não estiver no OpenAPI publicado, estes tipos fazem o papel do cliente gerado
 * em `core/api`. Só a facade, o mapper e o mock os usam; pages e components usam os models.
 * Quando a BE19 for publicada, regenerar o cliente e trocar estes tipos pelos gerados.
 */

/** `12` é o total oficial da função Educação; as demais são as três subfunções exibidas. */
export type ContaEducacaoDto = '12' | '12.361' | '12.362' | '12.364';

export type EstadoValorGastoDto = 'disponivel' | 'sem_informacao';

export interface ValorGastoEducacaoDto {
  conta: ContaEducacaoDto;
  /** String decimal em reais nominais com duas casas (`"0.00"` é zero declarado), ou `null`. */
  valor: string | null;
  estado: EstadoValorGastoDto;
}

export interface SubfuncaoGastosEducacaoDto extends ValorGastoEducacaoDto {
  /** `100 × valor / total da função 12`, com duas casas; `null` quando indisponível. */
  participacao_percentual: number | null;
}

export interface ConsultaAnualGastosDataDto {
  municipio: { co_municipio: number; no_municipio: string };
  filtros: { ano: number };
  fonte: { nome: 'DCA/Siconfi'; anexo: 'I-E'; data_carga: string | null };
  estagio: string;
  recorte_contabil: string;
  unidade: 'BRL';
  total_educacao: ValorGastoEducacaoDto;
  subfuncoes: SubfuncaoGastosEducacaoDto[];
}

/** `GET /gastos-educacao/municipios/{co_municipio}?ano={ano}`. */
export interface ConsultaAnualGastosResponseDto {
  descricao: 'consulta_anual_gastos_educacao';
  data: ConsultaAnualGastosDataDto;
}

/** `GET /gastos-educacao/filtros?co_municipio={co_municipio}`: exercícios em ordem crescente. */
export interface FiltrosGastosEducacaoResponseDto {
  descricao: 'filtros_gastos_educacao';
  data: { anos: number[] };
}

export interface ParametrosConsultaAnualGastos {
  co_municipio: number;
  ano: number;
}
