import { HttpClient } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import { Observable, defer, forkJoin, of, throwError } from 'rxjs';
import { catchError, delay, map } from 'rxjs/operators';

import { environment } from '../../../../environments/environment';
import { ApiConfiguration } from '../../../core/api/api-configuration';
import { getFiltrosTdiDistorcaoIdadeSerieFiltrosGet } from '../../../core/api/fn/distorcao-idade-serie/get-filtros-tdi-distorcao-idade-serie-filtros-get';
import {
  GetSerieTemporalTdiDistorcaoIdadeSerieMunicipiosCoMunicipioSerieTemporalGet$Params as ParametrosSerieTemporalTdi,
  getSerieTemporalTdiDistorcaoIdadeSerieMunicipiosCoMunicipioSerieTemporalGet,
} from '../../../core/api/fn/distorcao-idade-serie/get-serie-temporal-tdi-distorcao-idade-serie-municipios-co-municipio-serie-temporal-get';
import {
  GetVisaoGeralTdiDistorcaoIdadeSerieMunicipiosCoMunicipioGet$Params as ParametrosVisaoGeralTdi,
  getVisaoGeralTdiDistorcaoIdadeSerieMunicipiosCoMunicipioGet,
} from '../../../core/api/fn/distorcao-idade-serie/get-visao-geral-tdi-distorcao-idade-serie-municipios-co-municipio-get';
import { FiltrosTdiResponse } from '../../../core/api/models/filtros-tdi-response';
import { SerieTemporalTdiResponse } from '../../../core/api/models/serie-temporal-tdi-response';
import { VisaoGeralTdiResponse } from '../../../core/api/models/visao-geral-tdi-response';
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
  CatalogoDistorcaoModel,
  ComparacaoDistorcaoModel,
  ConsultaComparacaoDistorcao,
  IndicadorDistorcaoInfo,
  RecorteDistorcaoModel,
  RecorteVisaoGeralDistorcaoModel,
  SerieTemporalDistorcaoModel,
  VisaoGeralDistorcaoModel,
  infoIndicadorDistorcao,
} from '../models/distorcao-idade-serie.models';
import { ErroComparacaoMunicipioModel } from '../models/infraestrutura.models';

/** Atraso simulado das respostas fictícias, para a tela mostrar o carregamento. */
export const LATENCIA_DADOS_FICTICIOS_MS = new InjectionToken<number>(
  'LATENCIA_DADOS_FICTICIOS_MS',
  { providedIn: 'root', factory: () => 350 },
);

/**
 * Distorção Idade-Série: com `true`, as três telas usam dados fictícios no formato da
 * BE16/BE17, com o aviso de prévia. Com `false`, consomem a API: filtros e visão geral pela
 * BE16, série temporal e comparação pela BE17. O padrão vem de `environment.distorcaoFicticia`
 * (local usa a API; Vercel/produção seguem na prévia até a API publicada ter as rotas).
 */
export const DISTORCAO_DADOS_FICTICIOS = new InjectionToken<boolean>('DISTORCAO_DADOS_FICTICIOS', {
  providedIn: 'root',
  factory: () => environment.distorcaoFicticia,
});

const MENSAGEM_RECORTE_INVALIDO =
  'Recorte inválido. Selecione um intervalo de pelo menos dois anos e filtros disponíveis.';

const recorteInvalido = (): ErroComparacaoMunicipioModel => ({
  codigo: 'validation_error',
  mensagem: MENSAGEM_RECORTE_INVALIDO,
});

/** Distorção Idade-Série (FE18 visão geral, FE19 análise temporal, FE20 análise comparativa). */
@Injectable({ providedIn: 'root' })
export class DistorcaoIdadeSerieFacade {
  private readonly latencia = inject(LATENCIA_DADOS_FICTICIOS_MS);
  private readonly http = inject(HttpClient);
  private readonly apiConfig = inject(ApiConfiguration);
  private readonly ficticio = inject(DISTORCAO_DADOS_FICTICIOS);

  /** Municípios, anos, dependências, localizações e indicadores disponíveis (BE16). */
  listarFiltros(): Observable<CatalogoDistorcaoModel> {
    return this.filtros().pipe(
      map((dto) => mapFiltrosDistorcaoResponseToModel(dto, this.ficticio)),
      catchError((erro: unknown) => throwError(() => this.mapearErro(erro))),
    );
  }

  /** FE18: o mesmo catálogo, com as mensagens de erro da REQ08. */
  listarFiltrosVisaoGeral(): Observable<CatalogoDistorcaoModel> {
    return this.filtros().pipe(
      map((dto) => mapFiltrosDistorcaoResponseToModel(dto, this.ficticio)),
      catchError((erro: unknown) => throwError(() => mapErroVisaoGeralDistorcao(erro))),
    );
  }

  /**
   * Evolução anual das taxas de um município no recorte. A BE17 responde uma série (etapa +
   * série) por consulta, então são feitas uma consulta por indicador, em paralelo (no máximo
   * `LIMITE_INDICADORES_DISTORCAO`). Se qualquer uma falhar, a análise falha com o erro dela,
   * como `ErroComparacaoMunicipioModel`. Cancelar a inscrição cancela todas.
   */
  obterSerieTemporal(
    coMunicipio: number,
    recorte: RecorteDistorcaoModel,
  ): Observable<SerieTemporalDistorcaoModel> {
    const indicadores = recorte.indicadores
      .map((chave) => infoIndicadorDistorcao(chave))
      .filter((info): info is IndicadorDistorcaoInfo => info !== null);
    // Sem indicador o forkJoin terminaria sem emitir e a tela ficaria carregando.
    if (indicadores.length === 0 || indicadores.length !== recorte.indicadores.length) {
      return throwError(recorteInvalido);
    }
    return forkJoin(
      indicadores.map((indicador) =>
        this.serieTemporal({
          co_municipio: coMunicipio,
          ano_inicio: recorte.anoInicio,
          ano_fim: recorte.anoFim,
          dependencia: recorte.dependencia,
          localizacao: recorte.localizacao,
          etapa: indicador.etapa,
          serie: indicador.chave,
        }),
      ),
    ).pipe(
      map((respostas) => mapSerieTemporalDistorcaoResponseToModel(respostas, this.ficticio)),
      catchError((erro: unknown) => throwError(() => this.mapearErro(erro))),
    );
  }

  /**
   * FE20: uma análise temporal por item (um indicador cada), em paralelo. Se qualquer item
   * falhar, a comparação inteira falha com o erro daquele item.
   */
  obterComparacao(consulta: ConsultaComparacaoDistorcao): Observable<ComparacaoDistorcaoModel> {
    if (consulta.itens.length === 0) return throwError(recorteInvalido);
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
   * FE18: taxas oficiais das 17 medidas de um município (BE16) no ano, dependência e
   * localização escolhidos; sem ano, a API usa o último exercício carregado. Cancelar a
   * inscrição cancela a consulta.
   */
  obterVisaoGeral(
    coMunicipio: number,
    recorte: RecorteVisaoGeralDistorcaoModel,
  ): Observable<VisaoGeralDistorcaoModel> {
    return this.visaoGeral({
      co_municipio: coMunicipio,
      ...(recorte.ano === null ? {} : { ano: recorte.ano }),
      dependencia: recorte.dependencia,
      localizacao: recorte.localizacao,
    }).pipe(
      map((dto) => mapVisaoGeralDistorcaoResponseToModel(dto, this.ficticio)),
      catchError((erro: unknown) => throwError(() => mapErroVisaoGeralDistorcao(erro))),
    );
  }

  // Uma função por rota, com os parâmetros e a resposta do cliente gerado. Só aqui a facade
  // escolhe entre a API e os dados fictícios; os dois devolvem o mesmo formato.

  /** `GET /distorcao-idade-serie/filtros` (BE16). */
  private filtros(): Observable<FiltrosTdiResponse> {
    if (this.ficticio) return this.simular(gerarFiltrosFicticios);
    return getFiltrosTdiDistorcaoIdadeSerieFiltrosGet(this.http, this.apiConfig.rootUrl).pipe(
      map((resposta) => resposta.body),
    );
  }

  /** `GET /distorcao-idade-serie/municipios/{co}/serie-temporal` (BE17). */
  private serieTemporal(params: ParametrosSerieTemporalTdi): Observable<SerieTemporalTdiResponse> {
    if (this.ficticio) return this.simular(() => gerarSerieFicticia(params));
    return getSerieTemporalTdiDistorcaoIdadeSerieMunicipiosCoMunicipioSerieTemporalGet(
      this.http,
      this.apiConfig.rootUrl,
      params,
    ).pipe(map((resposta) => resposta.body));
  }

  /** `GET /distorcao-idade-serie/municipios/{co}` (BE16). */
  private visaoGeral(params: ParametrosVisaoGeralTdi): Observable<VisaoGeralTdiResponse> {
    if (this.ficticio) return this.simular(() => gerarVisaoGeralFicticia(params));
    return getVisaoGeralTdiDistorcaoIdadeSerieMunicipiosCoMunicipioGet(
      this.http,
      this.apiConfig.rootUrl,
      params,
    ).pipe(map((resposta) => resposta.body));
  }

  private simular<T>(gerar: () => T): Observable<T> {
    return defer(() => of(gerar())).pipe(delay(this.latencia));
  }

  /** Mesmos códigos e textos da análise temporal de infraestrutura; 422 com texto próprio. */
  private mapearErro(erro: unknown): ErroComparacaoMunicipioModel {
    const mapeado = mapComparacaoEscolaMunicipioErro(erro, 'municipio');
    return mapeado.codigo === 'validation_error' ? recorteInvalido() : mapeado;
  }
}
