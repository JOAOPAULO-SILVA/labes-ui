import { GetConsultaAnualGastosEducacaoMunicipiosCoMunicipioGet$Params } from '../../../core/api/fn/gastos-educacao/get-consulta-anual-gastos-educacao-municipios-co-municipio-get';
import { ConsultaAnualGastosResponse } from '../../../core/api/models/consulta-anual-gastos-response';
import { ContaEducacao } from '../../../core/api/models/conta-educacao';
import { FiltrosGastosResponse } from '../../../core/api/models/filtros-gastos-response';
import { SubfuncaoGastosEducacao } from '../../../core/api/models/subfuncao-gastos-educacao';
import { ValorGastoEducacao } from '../../../core/api/models/valor-gasto-educacao';

/**
 * BE19 (Taiga #99), publicada: os tipos da consulta anual vêm do cliente gerado em `core/api`.
 * Os apelidos abaixo mantêm os nomes usados pela facade, pelo mapper e pelo mock.
 */
export type ContaEducacaoDto = ContaEducacao;
export type EstadoValorGastoDto = ValorGastoEducacao['estado'];
export type ValorGastoEducacaoDto = ValorGastoEducacao;
export type SubfuncaoGastosEducacaoDto = SubfuncaoGastosEducacao;
/** `GET /gastos-educacao/municipios/{co_municipio}?ano={ano}`. */
export type ConsultaAnualGastosResponseDto = ConsultaAnualGastosResponse;
/** `GET /gastos-educacao/filtros?co_municipio={co_municipio}`: exercícios em ordem crescente. */
export type FiltrosGastosEducacaoResponseDto = FiltrosGastosResponse;
export type ParametrosConsultaAnualGastos =
  GetConsultaAnualGastosEducacaoMunicipiosCoMunicipioGet$Params;

/**
 * Contrato PROVISÓRIO da BE20 (Taiga #104), proposto pelo front na FE23 (#105) enquanto a BE20
 * não publica o seu. Reaproveita o envelope, a fonte e o formato dos valores da BE19 e o padrão
 * da série temporal da BE17. Ajustar quando o contrato oficial sair.
 */
export interface PontoSerieGastosEducacaoDto {
  ano: number;
  /** String decimal em reais nominais (`"0.00"` é zero declarado), ou `null` (ausência). */
  valor: string | null;
  estado: EstadoValorGastoDto;
}

export interface SerieGastosEducacaoDataDto {
  municipio: { co_municipio: number; no_municipio: string };
  filtros: { conta: ContaEducacaoDto };
  fonte: { nome: 'DCA/Siconfi'; anexo: 'I-E'; data_carga: string | null };
  estagio: string;
  recorte_contabil: string;
  unidade: 'BRL';
  /** Intervalo auditado (DAD13, #103) para o município; `null` sem exercícios carregados. */
  cobertura: { ano_inicio: number; ano_fim: number } | null;
  /** Um ponto por exercício do intervalo, em ordem crescente, inclusive os sem informação. */
  pontos: PontoSerieGastosEducacaoDto[];
}

/** `GET /gastos-educacao/municipios/{co_municipio}/serie-temporal?conta={conta}` (proposta). */
export interface SerieGastosEducacaoResponseDto {
  descricao: 'serie_temporal_gastos_educacao';
  data: SerieGastosEducacaoDataDto;
}

export interface ParametrosSerieGastos {
  co_municipio: number;
  conta: ContaEducacaoDto;
}
