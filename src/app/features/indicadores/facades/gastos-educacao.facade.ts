import { HttpClient } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import { Observable, defer, of, throwError } from 'rxjs';
import { catchError, delay, map } from 'rxjs/operators';

import { environment } from '../../../../environments/environment';
import { ApiConfiguration } from '../../../core/api/api-configuration';
import {
  GetConsultaAnualGastosEducacaoMunicipiosCoMunicipioGet$Params as ParametrosConsultaAnualGastos,
  getConsultaAnualGastosEducacaoMunicipiosCoMunicipioGet,
} from '../../../core/api/fn/gastos-educacao/get-consulta-anual-gastos-educacao-municipios-co-municipio-get';
import { getFiltrosGastosGastosEducacaoFiltrosGet } from '../../../core/api/fn/gastos-educacao/get-filtros-gastos-gastos-educacao-filtros-get';
import { ConsultaAnualGastosResponse } from '../../../core/api/models/consulta-anual-gastos-response';
import { FiltrosGastosResponse } from '../../../core/api/models/filtros-gastos-response';
import {
  mapConsultaAnualGastos,
  mapErroGastos,
  mapExerciciosGastos,
} from '../mappers/gastos-educacao.mapper';
import { MUNICIPIOS_SIE } from '../mocks/distorcao-idade-serie.mock';
import {
  gerarConsultaAnualFicticia,
  gerarExerciciosFicticios,
} from '../mocks/gastos-educacao.mock';
import {
  ConsultaAnualGastosModel,
  ExerciciosGastosModel,
  MunicipioGastosModel,
} from '../models/gastos-educacao.models';
import { LATENCIA_DADOS_FICTICIOS_MS } from './distorcao-idade-serie.facade';

/**
 * Gastos com Educação: com `false` (padrão em todos os ambientes), a tela consome a API da
 * BE19. Com `true`, usa dados fictícios no mesmo formato, com o aviso de prévia (útil sem a
 * API local ou para exercitar os estados da tela). O padrão vem de `environment.gastosFicticio`.
 */
export const GASTOS_DADOS_FICTICIOS = new InjectionToken<boolean>('GASTOS_DADOS_FICTICIOS', {
  providedIn: 'root',
  factory: () => environment.gastosFicticio,
});

/** FE22 (#100): consulta anual dos gastos municipais com Educação (BE19, #99). */
@Injectable({ providedIn: 'root' })
export class GastosEducacaoFacade {
  private readonly latencia = inject(LATENCIA_DADOS_FICTICIOS_MS);
  private readonly http = inject(HttpClient);
  private readonly apiConfig = inject(ApiConfiguration);
  private readonly ficticio = inject(GASTOS_DADOS_FICTICIOS);

  /** A tela avisa da prévia desde a abertura, antes de qualquer consulta. */
  readonly usaDadosFicticios = this.ficticio;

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

  // Só aqui a facade escolhe entre a API e os dados fictícios; os dois têm o mesmo formato.

  /** `GET /gastos-educacao/filtros?co_municipio=` (BE19). */
  private filtros(coMunicipio: number): Observable<FiltrosGastosResponse> {
    if (this.ficticio) return this.simular(() => gerarExerciciosFicticios(coMunicipio));
    return getFiltrosGastosGastosEducacaoFiltrosGet(this.http, this.apiConfig.rootUrl, {
      co_municipio: coMunicipio,
    }).pipe(map((resposta) => resposta.body));
  }

  /** `GET /gastos-educacao/municipios/{co_municipio}?ano=` (BE19). */
  private consultaAnual(
    params: ParametrosConsultaAnualGastos,
  ): Observable<ConsultaAnualGastosResponse> {
    if (this.ficticio) return this.simular(() => gerarConsultaAnualFicticia(params));
    return getConsultaAnualGastosEducacaoMunicipiosCoMunicipioGet(
      this.http,
      this.apiConfig.rootUrl,
      params,
    ).pipe(map((resposta) => resposta.body));
  }

  private simular<T>(gerar: () => T): Observable<T> {
    return defer(() => of(gerar())).pipe(delay(this.latencia));
  }
}
