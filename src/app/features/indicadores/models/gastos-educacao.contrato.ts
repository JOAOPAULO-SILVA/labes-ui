import { GetComparacaoEscolaGastosEducacaoEscolasCoEntidadeComparacaoGet$Params } from '../../../core/api/fn/gastos-educacao/get-comparacao-escola-gastos-educacao-escolas-co-entidade-comparacao-get';
import { GetEscolasElegiveisGastosEducacaoMunicipiosCoMunicipioEscolasGet$Params } from '../../../core/api/fn/gastos-educacao/get-escolas-elegiveis-gastos-educacao-municipios-co-municipio-escolas-get';
import { CoberturaIndicador } from '../../../core/api/models/cobertura-indicador';
import { ComparacaoAnualEscola } from '../../../core/api/models/comparacao-anual-escola';
import { EscolaElegivel } from '../../../core/api/models/escola-elegivel';
import { EscolasElegiveisResponse } from '../../../core/api/models/escolas-elegiveis-response';
import { GastosEscolaResponse } from '../../../core/api/models/gastos-escola-response';
import { ReferenciaPares } from '../../../core/api/models/referencia-pares';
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

/**
 * BE21 (Taiga #115): gastos municipais e regionais e o indicador da escola. Contrato publicado na
 * main do labes-api e no Render (`docs/gastos-educacao/BE21_COMPARACAO_ESCOLA.md`).
 */
export type GastosEscolaResponseDto = GastosEscolaResponse;
export type ComparacaoAnualEscolaDto = ComparacaoAnualEscola;
export type ReferenciaParesDto = ReferenciaPares;
export type CoberturaIndicadorDto = CoberturaIndicador;
/** `GET /gastos-educacao/escolas/{co_entidade}/comparacao?ano_inicio=&ano_fim=&conta=&indicador=`. */
export type ParametrosGastosEscola =
  GetComparacaoEscolaGastosEducacaoEscolasCoEntidadeComparacaoGet$Params;

/** BE21, seletor: escolas municipais com Ensino Fundamental em pelo menos um ano do período. */
export type EscolasElegiveisResponseDto = EscolasElegiveisResponse;
export type EscolaElegivelDto = EscolaElegivel;
/** `GET /gastos-educacao/municipios/{co_municipio}/escolas?ano_inicio=&ano_fim=`. */
export type ParametrosEscolasElegiveis =
  GetEscolasElegiveisGastosEducacaoMunicipiosCoMunicipioEscolasGet$Params;
