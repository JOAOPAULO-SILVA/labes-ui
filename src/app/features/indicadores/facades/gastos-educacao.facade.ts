import { HttpClient } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import { Observable, defer, of, throwError } from 'rxjs';
import { catchError, delay, map, switchMap } from 'rxjs/operators';

import { environment } from '../../../../environments/environment';
import { ApiConfiguration } from '../../../core/api/api-configuration';
import { getConsultaAnualGastosEducacaoMunicipiosCoMunicipioGet } from '../../../core/api/fn/gastos-educacao/get-consulta-anual-gastos-educacao-municipios-co-municipio-get';
import { getFiltrosGastosGastosEducacaoFiltrosGet } from '../../../core/api/fn/gastos-educacao/get-filtros-gastos-gastos-educacao-filtros-get';
import { getSerieTemporalGastosGastosEducacaoMunicipiosCoMunicipioSerieTemporalGet } from '../../../core/api/fn/gastos-educacao/get-serie-temporal-gastos-gastos-educacao-municipios-co-municipio-serie-temporal-get';
import {
  mapConsultaAnualGastos,
  mapErroGastos,
  intervaloSerieGastos,
  mapExerciciosGastos,
  serieGastosSemExercicios,
  mapSerieGastos,
} from '../mappers/gastos-educacao.mapper';
import { MUNICIPIOS_SIE } from '../mocks/distorcao-idade-serie.mock';
import {
  gerarConsultaAnualFicticia,
  gerarExerciciosFicticios,
  gerarSerieGastosFicticia,
} from '../mocks/gastos-educacao.mock';
import {
  ConsultaAnualGastosResponseDto,
  FiltrosGastosEducacaoResponseDto,
  ParametrosConsultaAnualGastos,
  ParametrosSerieGastos,
  SerieGastosEducacaoResponseDto,
} from '../models/gastos-educacao.contrato';
import {
  ConsultaAnualGastosModel,
  ContaEducacao,
  ExerciciosGastosModel,
  MunicipioGastosModel,
  SerieGastosEducacaoModel,
} from '../models/gastos-educacao.models';
import { LATENCIA_DADOS_FICTICIOS_MS } from './distorcao-idade-serie.facade';

/**
 * Gastos com Educação, consulta anual: com `false` (padrão em todos os ambientes), a tela
 * consome a API da BE19. Com `true`, usa dados fictícios no mesmo formato, com o aviso de
 * prévia (útil sem a API local). O padrão vem de `environment.gastosFicticio`.
 */
export const GASTOS_DADOS_FICTICIOS = new InjectionToken<boolean>('GASTOS_DADOS_FICTICIOS', {
  providedIn: 'root',
  factory: () => environment.gastosFicticio,
});

/**
 * Série temporal dos gastos (FE23): flag separada da consulta anual porque a BE20 (#104) pode
 * ser publicada depois da BE19. O padrão vem de `environment.gastosSerieFicticia`.
 */
export const GASTOS_SERIE_DADOS_FICTICIOS = new InjectionToken<boolean>(
  'GASTOS_SERIE_DADOS_FICTICIOS',
  { providedIn: 'root', factory: () => environment.gastosSerieFicticia },
);

/** FE22 (#100): consulta anual dos gastos municipais com Educação (BE19, #99). */
@Injectable({ providedIn: 'root' })
export class GastosEducacaoFacade {
  private readonly latencia = inject(LATENCIA_DADOS_FICTICIOS_MS);
  private readonly http = inject(HttpClient);
  private readonly apiConfig = inject(ApiConfiguration);
  private readonly ficticio = inject(GASTOS_DADOS_FICTICIOS);
  private readonly serieFicticia = inject(GASTOS_SERIE_DADOS_FICTICIOS);

  /** A tela avisa da prévia desde a abertura, antes de qualquer consulta. */
  readonly usaDadosFicticios = this.ficticio;
  /** Idem, para a série temporal (FE23). */
  readonly serieUsaDadosFicticios = this.serieFicticia;

  /** Os municípios do SIE, os mesmos do seletor das demais áreas. */
  listarMunicipios(): Observable<MunicipioGastosModel[]> {
    return of(
      [...MUNICIPIOS_SIE]
        .map((m) => ({ codigo: m.co_municipio, nome: m.no_municipio }))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    );
  }

  /** Exercícios carregados para o município, em ordem crescente (pode ser vazio). */
  listarExercicios(coMunicipio: number): Observable<ExerciciosGastosModel> {
    return this.filtros(coMunicipio).pipe(
      map((dto) => mapExerciciosGastos(dto, this.ficticio)),
      catchError((erro: unknown) => throwError(() => mapErroGastos(erro))),
    );
  }

  /** Total da função 12 e as três subfunções do município no exercício. */
  obterConsultaAnual(coMunicipio: number, ano: number): Observable<ConsultaAnualGastosModel> {
    return this.consultaAnual({ co_municipio: coMunicipio, ano }).pipe(
      map((dto) => mapConsultaAnualGastos(dto, this.ficticio)),
      catchError((erro: unknown) => throwError(() => mapErroGastos(erro))),
    );
  }

  /**
   * FE23 (#105): série anual do município numa classificação (total ou uma subfunção). O
   * intervalo sai do catálogo de exercícios do município (BE19), que a BE20 exige explícito.
   */
  obterSerie(coMunicipio: number, conta: ContaEducacao): Observable<SerieGastosEducacaoModel> {
    return this.catalogoSerie(coMunicipio).pipe(
      map((dto) => intervaloSerieGastos(dto.data.anos)),
      switchMap(({ cobertura, consulta }) =>
        cobertura
          ? this.serie({ co_municipio: coMunicipio, conta, ...consulta }).pipe(
              map((dto) => mapSerieGastos(dto, this.serieFicticia, cobertura)),
            )
          : of(serieGastosSemExercicios(this.municipio(coMunicipio), conta, this.serieFicticia)),
      ),
      catchError((erro: unknown) => throwError(() => mapErroGastos(erro))),
    );
  }

  // Só aqui a facade escolhe entre a API e os dados fictícios; os dois têm o mesmo formato.

  /** `GET /gastos-educacao/filtros?co_municipio=` (BE19). */
  private filtros(coMunicipio: number): Observable<FiltrosGastosEducacaoResponseDto> {
    if (this.ficticio) return this.simular(() => gerarExerciciosFicticios(coMunicipio));
    return getFiltrosGastosGastosEducacaoFiltrosGet(this.http, this.apiConfig.rootUrl, {
      co_municipio: coMunicipio,
    }).pipe(map((resposta) => resposta.body));
  }

  /** `GET /gastos-educacao/municipios/{co_municipio}?ano=` (BE19). */
  private consultaAnual(
    params: ParametrosConsultaAnualGastos,
  ): Observable<ConsultaAnualGastosResponseDto> {
    if (this.ficticio) return this.simular(() => gerarConsultaAnualFicticia(params));
    return getConsultaAnualGastosEducacaoMunicipiosCoMunicipioGet(
      this.http,
      this.apiConfig.rootUrl,
      params,
    ).pipe(map((resposta) => resposta.body));
  }

  private municipio(codigo: number): MunicipioGastosModel {
    const m = MUNICIPIOS_SIE.find((x) => x.co_municipio === codigo);
    return { codigo, nome: m?.no_municipio ?? '' };
  }

  /** Catálogo de exercícios para a série: segue a flag da série, não a da consulta anual. */
  private catalogoSerie(coMunicipio: number): Observable<FiltrosGastosEducacaoResponseDto> {
    if (this.serieFicticia) return this.simular(() => gerarExerciciosFicticios(coMunicipio));
    return getFiltrosGastosGastosEducacaoFiltrosGet(this.http, this.apiConfig.rootUrl, {
      co_municipio: coMunicipio,
    }).pipe(map((resposta) => resposta.body));
  }

  /** `GET /gastos-educacao/municipios/{co_municipio}/serie-temporal?ano_inicio=&ano_fim=&conta=` (BE20). */
  private serie(params: ParametrosSerieGastos): Observable<SerieGastosEducacaoResponseDto> {
    if (this.serieFicticia) return this.simular(() => gerarSerieGastosFicticia(params));
    return getSerieTemporalGastosGastosEducacaoMunicipiosCoMunicipioSerieTemporalGet(
      this.http,
      this.apiConfig.rootUrl,
      params,
    ).pipe(map((resposta) => resposta.body));
  }

  private simular<T>(gerar: () => T): Observable<T> {
    return defer(() => of(gerar())).pipe(delay(this.latencia));
  }
}
