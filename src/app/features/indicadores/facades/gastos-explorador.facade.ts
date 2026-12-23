import { HttpClient } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import { Observable, defer, of, throwError } from 'rxjs';
import { catchError, delay, map } from 'rxjs/operators';

import { environment } from '../../../../environments/environment';
import { ApiConfiguration } from '../../../core/api/api-configuration';
import {
  NomeMunicipio,
  mapErroExplorador,
  mapExploradorGastos,
  mapSerieExplorador,
} from '../mappers/gastos-explorador.mapper';
import { MUNICIPIOS_SIE } from '../mocks/distorcao-idade-serie.mock';
import {
  gerarExploradorFicticio,
  gerarSerieExploradorFicticia,
} from '../mocks/gastos-explorador.mock';
import { MunicipioGastosModel } from '../models/gastos-educacao.models';
import {
  ExploradorGastosResponseDto,
  ParametrosExploradorGastos,
  ParametrosSerieExploradorGastos,
  SerieExploradorGastosResponseDto,
} from '../models/gastos-explorador.contrato';
import {
  ANO_FIM_EXPLORADOR,
  ANO_INICIO_EXPLORADOR,
  ConsultaExploradorModel,
  ConsultaSerieExploradorModel,
  ExploradorGastosModel,
  SerieExploradorModel,
} from '../models/gastos-explorador.models';
import { LATENCIA_DADOS_FICTICIOS_MS } from './distorcao-idade-serie.facade';
import { GastosEducacaoFacade } from './gastos-educacao.facade';

/**
 * Explorador de despesas (FE25/FE26): com `true` (padrão enquanto a BE22 #117 não existe), a
 * tela usa dados simulados no formato da proposta de contrato, com o aviso de prévia. Com
 * `false`, consulta as rotas propostas no back. O padrão vem de
 * `environment.gastosExploradorFicticio`.
 */
export const GASTOS_EXPLORADOR_DADOS_FICTICIOS = new InjectionToken<boolean>(
  'GASTOS_EXPLORADOR_DADOS_FICTICIOS',
  { providedIn: 'root', factory: () => environment.gastosExploradorFicticio },
);

const nomeMunicipio: NomeMunicipio = (codigo) =>
  MUNICIPIOS_SIE.find((m) => m.co_municipio === codigo)?.no_municipio ?? '';

/** H4 #110: compara dois municípios e as referências regional e do SIE por função e subfunção. */
@Injectable({ providedIn: 'root' })
export class GastosExploradorFacade {
  private readonly latencia = inject(LATENCIA_DADOS_FICTICIOS_MS);
  private readonly http = inject(HttpClient);
  private readonly apiConfig = inject(ApiConfiguration);
  private readonly gastos = inject(GastosEducacaoFacade);
  private readonly ficticio = inject(GASTOS_EXPLORADOR_DADOS_FICTICIOS);

  /** A tela avisa da prévia desde a abertura, antes de qualquer consulta. */
  readonly usaDadosFicticios = this.ficticio;

  /** Os municípios do SIE, os mesmos das demais visões de gastos. */
  listarMunicipios(): Observable<MunicipioGastosModel[]> {
    return this.gastos.listarMunicipios();
  }

  /** FE25 (#118): a tabela do exercício, na medida escolhida. */
  obterExplorador(consulta: ConsultaExploradorModel): Observable<ExploradorGastosModel> {
    return this.comparativo({
      co_municipio: consulta.principal,
      co_municipio_comparado: consulta.comparado,
      ano: consulta.ano,
      medida: consulta.medida,
    }).pipe(
      map((dto) => mapExploradorGastos(dto, this.ficticio, nomeMunicipio)),
      catchError((erro: unknown) => throwError(() => mapErroExplorador(erro))),
    );
  }

  /** FE26 (#119): a evolução de uma conta em todos os exercícios auditados (2022–2025). */
  obterSerie(consulta: ConsultaSerieExploradorModel): Observable<SerieExploradorModel> {
    return this.serie({
      co_municipio: consulta.principal,
      co_municipio_comparado: consulta.comparado,
      conta: consulta.conta,
      medida: consulta.medida,
      ano_inicio: ANO_INICIO_EXPLORADOR,
      ano_fim: ANO_FIM_EXPLORADOR,
    }).pipe(
      map((dto) => mapSerieExplorador(dto, this.ficticio, nomeMunicipio)),
      catchError((erro: unknown) => throwError(() => mapErroExplorador(erro))),
    );
  }

  // Só aqui a facade escolhe entre a API e os dados simulados; os dois têm o mesmo formato.
  // Sem a BE22 no OpenAPI, a chamada real usa o HttpClient direto, como a FE23 antes da BE20.

  /** `GET /gastos-educacao/municipios/{co_municipio}/comparativo` (proposta da BE22). */
  private comparativo(params: ParametrosExploradorGastos): Observable<ExploradorGastosResponseDto> {
    if (this.ficticio) return this.simular(() => gerarExploradorFicticio(params));
    const { co_municipio, ...query } = params;
    return this.http.get<ExploradorGastosResponseDto>(
      `${this.apiConfig.rootUrl}/gastos-educacao/municipios/${co_municipio}/comparativo`,
      { params: { ...query } },
    );
  }

  /** `GET /gastos-educacao/municipios/{co_municipio}/comparativo/serie-temporal` (proposta da BE22). */
  private serie(
    params: ParametrosSerieExploradorGastos,
  ): Observable<SerieExploradorGastosResponseDto> {
    if (this.ficticio) return this.simular(() => gerarSerieExploradorFicticia(params));
    const { co_municipio, ...query } = params;
    return this.http.get<SerieExploradorGastosResponseDto>(
      `${this.apiConfig.rootUrl}/gastos-educacao/municipios/${co_municipio}/comparativo/serie-temporal`,
      { params: { ...query } },
    );
  }

  private simular<T>(gerar: () => T): Observable<T> {
    return defer(() => of(gerar())).pipe(delay(this.latencia));
  }
}
