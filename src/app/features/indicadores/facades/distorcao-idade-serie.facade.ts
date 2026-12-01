import { HttpClient } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import { Observable, defer, forkJoin, of, throwError } from 'rxjs';
import { catchError, delay, map } from 'rxjs/operators';

import { ApiConfiguration } from '../../../core/api/api-configuration';
import { getFiltrosTdiDistorcaoIdadeSerieFiltrosGet } from '../../../core/api/fn/distorcao-idade-serie/get-filtros-tdi-distorcao-idade-serie-filtros-get';
import { getVisaoGeralTdiDistorcaoIdadeSerieMunicipiosCoMunicipioGet } from '../../../core/api/fn/distorcao-idade-serie/get-visao-geral-tdi-distorcao-idade-serie-municipios-co-municipio-get';
import {
  mapComparacaoDistorcao,
  mapErroVisaoGeralDistorcao,
  mapFiltrosDistorcaoResponseToModel,
  mapSerieTemporalDistorcaoResponseToModel,
  mapVisaoGeralDistorcaoResponseToModel,
} from '../mappers/distorcao-idade-serie.mapper';
import { mapComparacaoEscolaMunicipioErro } from '../mappers/infraestrutura.mapper';
import {
  gerarFiltrosFicticios,
  gerarSerieFicticia,
  gerarVisaoGeralFicticia,
} from '../mocks/distorcao-idade-serie.mock';
import {
  FiltrosDistorcaoResponseDto,
  ParametrosSerieDistorcaoDto,
  SerieTemporalDistorcaoResponseDto,
} from '../models/distorcao-idade-serie.api';
import {
  CatalogoDistorcaoModel,
  ComparacaoDistorcaoModel,
  ConsultaComparacaoDistorcao,
  RecorteDistorcaoModel,
  RecorteVisaoGeralDistorcaoModel,
  SerieTemporalDistorcaoModel,
  VisaoGeralDistorcaoModel,
} from '../models/distorcao-idade-serie.models';
import { ErroComparacaoMunicipioModel } from '../models/infraestrutura.models';

/** Atraso simulado das respostas fictícias, para a tela mostrar o carregamento. */
export const LATENCIA_DADOS_FICTICIOS_MS = new InjectionToken<number>(
  'LATENCIA_DADOS_FICTICIOS_MS',
  { providedIn: 'root', factory: () => 350 },
);

/**
 * Enquanto a BE16/BE17 não existem, as respostas são fictícias e seguem a proposta de
 * contrato (`docs/contratos/distorcao-idade-serie.md`). Na integração: regenerar o cliente,
 * trocar `buscarFiltros`/`buscarSerie` pelas funções geradas em `core/api` (como em
 * `InfraestruturaFacade.obterVisaoTemporalMunicipio`) e passar esta constante para `false`.
 */
const DADOS_FICTICIOS = true;

/**
 * FE18: a BE16 existe no labes-api, mas não está publicada na API deste fork. Com `true`
 * (padrão), a Visão geral usa dados fictícios no formato da BE16, com o aviso de prévia na
 * tela. Quando a API publicada tiver a BE16, troque o padrão para `false`: a tela passa a
 * consumir o cliente gerado em `core/api`, sem outra mudança.
 */
export const VISAO_GERAL_DISTORCAO_FICTICIA = new InjectionToken<boolean>(
  'VISAO_GERAL_DISTORCAO_FICTICIA',
  { providedIn: 'root', factory: () => true },
);

const MENSAGEM_RECORTE_INVALIDO =
  'Recorte inválido. Selecione um intervalo de pelo menos dois anos e filtros disponíveis.';

/** Distorção Idade-Série (FE19 análise temporal, FE20 análise comparativa). */
@Injectable({ providedIn: 'root' })
export class DistorcaoIdadeSerieFacade {
  private readonly latencia = inject(LATENCIA_DADOS_FICTICIOS_MS);
  private readonly http = inject(HttpClient);
  private readonly apiConfig = inject(ApiConfiguration);
  private readonly visaoGeralFicticia = inject(VISAO_GERAL_DISTORCAO_FICTICIA);

  /** Municípios, anos, dependências, localizações e indicadores disponíveis. */
  listarFiltros(): Observable<CatalogoDistorcaoModel> {
    return this.buscarFiltros().pipe(
      map((dto) => mapFiltrosDistorcaoResponseToModel(dto, DADOS_FICTICIOS)),
      catchError((erro: unknown) => throwError(() => this.mapearErro(erro))),
    );
  }

  /**
   * Evolução anual das taxas de um município no recorte (BE17). Falhas chegam como
   * `ErroComparacaoMunicipioModel`. Cancelar a inscrição cancela a consulta.
   */
  obterSerieTemporal(
    coMunicipio: number,
    recorte: RecorteDistorcaoModel,
  ): Observable<SerieTemporalDistorcaoModel> {
    return this.buscarSerie({
      co_municipio: coMunicipio,
      ano_inicio: recorte.anoInicio,
      ano_fim: recorte.anoFim,
      dependencia: recorte.dependencia,
      localizacao: recorte.localizacao,
      indicadores: [...recorte.indicadores],
    }).pipe(
      map((dto) => mapSerieTemporalDistorcaoResponseToModel(dto, DADOS_FICTICIOS)),
      catchError((erro: unknown) => throwError(() => this.mapearErro(erro))),
    );
  }

  /**
   * FE20: uma consulta da BE17 por item, em paralelo. Se qualquer item falhar, a comparação
   * inteira falha com o erro daquele item.
   */
  obterComparacao(consulta: ConsultaComparacaoDistorcao): Observable<ComparacaoDistorcaoModel> {
    if (consulta.itens.length === 0) {
      return throwError(
        (): ErroComparacaoMunicipioModel => ({
          codigo: 'validation_error',
          mensagem: MENSAGEM_RECORTE_INVALIDO,
        }),
      );
    }
    return forkJoin(
      consulta.itens.map((item) =>
        this.obterSerieTemporal(item.coMunicipio, {
          anoInicio: consulta.anoInicio,
          anoFim: consulta.anoFim,
          dependencia: item.dependencia,
          localizacao: item.localizacao,
          indicadores: [consulta.indicador],
        }),
      ),
    ).pipe(map((respostas) => mapComparacaoDistorcao(consulta, respostas)));
  }

  /**
   * FE18: catálogo da BE16 (`GET /distorcao-idade-serie/filtros`), ou o fictício enquanto
   * `VISAO_GERAL_DISTORCAO_FICTICIA` estiver ligado.
   */
  listarFiltrosVisaoGeral(): Observable<CatalogoDistorcaoModel> {
    if (this.visaoGeralFicticia) return this.listarFiltros();
    return getFiltrosTdiDistorcaoIdadeSerieFiltrosGet(this.http, this.apiConfig.rootUrl).pipe(
      map((resposta) => mapFiltrosDistorcaoResponseToModel(resposta.body, false)),
      catchError((erro: unknown) => throwError(() => mapErroVisaoGeralDistorcao(erro))),
    );
  }

  /**
   * FE18: taxas oficiais das 17 medidas de um município (BE16) no ano, dependência e
   * localização escolhidos. Cancelar a inscrição cancela a consulta.
   */
  obterVisaoGeral(
    coMunicipio: number,
    recorte: RecorteVisaoGeralDistorcaoModel,
  ): Observable<VisaoGeralDistorcaoModel> {
    if (this.visaoGeralFicticia) {
      return this.simular(() =>
        gerarVisaoGeralFicticia(coMunicipio, recorte.ano, recorte.dependencia, recorte.localizacao),
      ).pipe(
        map((dto) => mapVisaoGeralDistorcaoResponseToModel(dto, true)),
        catchError((erro: unknown) => throwError(() => mapErroVisaoGeralDistorcao(erro))),
      );
    }
    return getVisaoGeralTdiDistorcaoIdadeSerieMunicipiosCoMunicipioGet(
      this.http,
      this.apiConfig.rootUrl,
      {
        co_municipio: coMunicipio,
        ...(recorte.ano === null ? {} : { ano: recorte.ano }),
        dependencia: recorte.dependencia,
        localizacao: recorte.localizacao,
      },
    ).pipe(
      map((resposta) => mapVisaoGeralDistorcaoResponseToModel(resposta.body)),
      catchError((erro: unknown) => throwError(() => mapErroVisaoGeralDistorcao(erro))),
    );
  }

  private buscarFiltros(): Observable<FiltrosDistorcaoResponseDto> {
    return this.simular(gerarFiltrosFicticios);
  }

  private buscarSerie(
    parametros: ParametrosSerieDistorcaoDto,
  ): Observable<SerieTemporalDistorcaoResponseDto> {
    return this.simular(() => gerarSerieFicticia(parametros));
  }

  private simular<T>(gerar: () => T): Observable<T> {
    return defer(() => of(gerar())).pipe(delay(this.latencia));
  }

  /** Mesmos códigos e textos da análise temporal de infraestrutura; 422 com texto próprio. */
  private mapearErro(erro: unknown): ErroComparacaoMunicipioModel {
    const mapeado = mapComparacaoEscolaMunicipioErro(erro, 'municipio');
    return mapeado.codigo === 'validation_error'
      ? { ...mapeado, mensagem: MENSAGEM_RECORTE_INVALIDO }
      : mapeado;
  }
}
