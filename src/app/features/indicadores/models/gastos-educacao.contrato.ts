import { GetConsultaAnualGastosEducacaoMunicipiosCoMunicipioGet$Params } from '../../../core/api/fn/gastos-educacao/get-consulta-anual-gastos-educacao-municipios-co-municipio-get';
import { ConsultaAnualGastosResponse } from '../../../core/api/models/consulta-anual-gastos-response';
import { ContaEducacao } from '../../../core/api/models/conta-educacao';
import { FiltrosGastosResponse } from '../../../core/api/models/filtros-gastos-response';
import { SubfuncaoGastosEducacao } from '../../../core/api/models/subfuncao-gastos-educacao';
import { ValorGastoEducacao } from '../../../core/api/models/valor-gasto-educacao';
import { GetSerieTemporalGastosGastosEducacaoMunicipiosCoMunicipioSerieTemporalGet$Params } from '../../../core/api/fn/gastos-educacao/get-serie-temporal-gastos-gastos-educacao-municipios-co-municipio-serie-temporal-get';
import { PontoSerieTemporalGastos } from '../../../core/api/models/ponto-serie-temporal-gastos';
import { SerieTemporalGastosResponse } from '../../../core/api/models/serie-temporal-gastos-response';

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
 * BE20 (Taiga #104): série temporal por classificação, no contrato final do labes-api
 * (PR rbecamend/labes-api#36, `docs/gastos-educacao/BE104_SERIE_TEMPORAL_CLASSIFICACAO.md`).
 * Os tipos vêm do cliente gerado a partir do `openapi-be104.json` da BE20.
 */
export type DisponibilidadeSerieGastoDto = PontoSerieTemporalGastos['disponibilidade'];
export type PontoSerieGastosEducacaoDto = PontoSerieTemporalGastos;
/** `GET /gastos-educacao/municipios/{co_municipio}/serie-temporal?ano_inicio=&ano_fim=&conta=`. */
export type SerieGastosEducacaoResponseDto = SerieTemporalGastosResponse;
export type ParametrosSerieGastos =
  GetSerieTemporalGastosGastosEducacaoMunicipiosCoMunicipioSerieTemporalGet$Params;
