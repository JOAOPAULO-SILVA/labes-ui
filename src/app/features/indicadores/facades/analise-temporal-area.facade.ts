import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { InjectionToken, Provider, Type, inject } from '@angular/core';
import { Observable, defer, of, throwError } from 'rxjs';
import { catchError, delay, map, switchMap } from 'rxjs/operators';

import { environment } from '../../../../environments/environment';
import { ApiConfiguration } from '../../../core/api/api-configuration';
import { ComparacaoInfraestruturaResponse } from '../../../core/api/models/comparacao-infraestrutura-response';
import { VisaoTemporalMunicipioInfraestruturaResponse } from '../../../core/api/models/visao-temporal-municipio-infraestrutura-response';
import {
  mapComparacaoEscolaMunicipioErro,
  mapComparacaoEscolaMunicipioResponseToModel,
  mapVisaoTemporalMunicipioResponseToModel,
} from '../mappers/infraestrutura.mapper';
import {
  gerarComparacaoAreaFicticia,
  gerarVisaoMunicipioAreaFicticia,
} from '../mocks/analise-temporal-area.mock';
import {
  ComparacaoEscolaMunicipioModel,
  DadosFiltrosModel,
  EscolaBuscaModel,
  RecorteMunicipioModel,
  RecorteTemporalModel,
  VisaoTemporalMunicipioModel,
} from '../models/infraestrutura.models';
import {
  AREA_ANALISE_TEMPORAL,
  ANOS_FICTICIOS,
  AreaAnaliseTemporal,
  ConfigAreaAnaliseTemporal,
} from '../utils/area-analise-temporal';
import { LATENCIA_DADOS_FICTICIOS_MS } from './distorcao-idade-serie.facade';
import { InfraestruturaFacade } from './infraestrutura.facade';

/**
 * Recorte da comparação da escola. `indicadores` só vale para acessibilidade e conectividade
 * (proposta da BE23/BE24); ausente, o índice usa todos os indicadores da área, como na BE13.
 */
export interface RecorteComparacaoAreaModel extends RecorteTemporalModel {
  indicadores?: string[];
}

/** O que as telas da análise temporal (escola, município, comparação múltipla) consomem. */
export interface FonteAnaliseTemporal {
  listarEscolasParaBusca(): Observable<EscolaBuscaModel[]>;
  listarFiltros(): Observable<DadosFiltrosModel>;
  obterComparacaoEscolaMunicipio(
    coEntidade: number,
    recorte?: RecorteComparacaoAreaModel,
  ): Observable<ComparacaoEscolaMunicipioModel>;
  obterVisaoTemporalMunicipio(
    coMunicipio: number,
    recorte: RecorteMunicipioModel,
  ): Observable<VisaoTemporalMunicipioModel>;
}

/** Fonte dos dados da área; padrão: a API de infraestrutura (BE13/BE15). */
export const FONTE_ANALISE_TEMPORAL = new InjectionToken<FonteAnaliseTemporal>(
  'FONTE_ANALISE_TEMPORAL',
  { providedIn: 'root', factory: () => inject(InfraestruturaFacade) },
);

/** Quem fornece os filtros reais (`/filtros?painel=`) da área. */
export interface FonteFiltrosArea {
  listarFiltros(): Observable<DadosFiltrosModel>;
}

/** Áreas cuja análise temporal depende de uma API própria: BE23 e BE24. */
export type AreaComApiPropria = Exclude<AreaAnaliseTemporal, 'infraestrutura'>;

/**
 * `true` enquanto a BE23 (acessibilidade) ou a BE24 (conectividade) não estiver no Render: a
 * área usa os dados simulados e mostra o aviso de prévia. Com `false`, consome as rotas
 * propostas em `docs/contratos/acessibilidade-conectividade-be23-be24.md`.
 */
export const ANALISE_TEMPORAL_AREA_FICTICIA = new InjectionToken<
  Readonly<Record<AreaComApiPropria, boolean>>
>('ANALISE_TEMPORAL_AREA_FICTICIA', {
  providedIn: 'root',
  factory: () => ({
    acessibilidade: environment.acessibilidadeTemporalFicticia,
    conectividade: environment.conectividadeTemporalFicticia,
  }),
});

/**
 * Acessibilidade e conectividade enquanto a API não tem as rotas de comparação e de visão
 * Município: escolas do catálogo local, anos e municípios do `/filtros` da área e séries
 * fictícias (`mocks/analise-temporal-area.mock.ts`). Os erros seguem o formato da
 * infraestrutura (`ErroComparacaoMunicipioModel`).
 */
export class AnaliseTemporalFicticiaFacade implements FonteAnaliseTemporal {
  constructor(
    private readonly config: ConfigAreaAnaliseTemporal,
    private readonly filtros: FonteFiltrosArea,
    private readonly catalogo: InfraestruturaFacade,
    private readonly latencia: number,
  ) {}

  private get parametros() {
    return {
      area: this.config.area,
      indicadores: this.config.indicadores,
      semente: this.config.semente,
    };
  }

  listarEscolasParaBusca(): Observable<EscolaBuscaModel[]> {
    return this.catalogo.listarEscolasParaBusca();
  }

  /** Anos do `/filtros` da área; sem resposta, os anos dos dados fictícios. */
  listarFiltros(): Observable<DadosFiltrosModel> {
    return this.filtros
      .listarFiltros()
      .pipe(map((f) => (f.anos.length ? f : { ...f, anos: [...ANOS_FICTICIOS] })));
  }

  obterComparacaoEscolaMunicipio(
    coEntidade: number,
    recorte?: RecorteComparacaoAreaModel,
  ): Observable<ComparacaoEscolaMunicipioModel> {
    const efetivo: RecorteComparacaoAreaModel = recorte ?? {
      rede_ensino: [],
      ano_inicio: ANOS_FICTICIOS[0],
      ano_fim: ANOS_FICTICIOS[ANOS_FICTICIOS.length - 1],
    };
    return this.catalogo.listarEscolasParaBusca().pipe(
      switchMap((escolas) =>
        this.simular(() => {
          const escola = escolas.find((e) => e.co_entidade === coEntidade);
          if (!escola) throw naoEncontrado('Escola não encontrada no catálogo do SIE.');
          return gerarComparacaoAreaFicticia(this.parametros, escola, efetivo);
        }),
      ),
      catchError((erro: unknown) => throwError(() => mapComparacaoEscolaMunicipioErro(erro))),
    );
  }

  obterVisaoTemporalMunicipio(
    coMunicipio: number,
    recorte: RecorteMunicipioModel,
  ): Observable<VisaoTemporalMunicipioModel> {
    return this.catalogo.listarEscolasParaBusca().pipe(
      switchMap((escolas) =>
        this.simular(() => {
          const nome = escolas.find((e) => e.codigoMunicipio === coMunicipio)?.municipio;
          if (!nome) throw naoEncontrado('Município não encontrado no recorte do SIE.');
          return gerarVisaoMunicipioAreaFicticia(
            this.parametros,
            { co_municipio: coMunicipio, no_municipio: nome },
            recorte,
          );
        }),
      ),
      catchError((erro: unknown) =>
        throwError(() => mapComparacaoEscolaMunicipioErro(erro, 'municipio')),
      ),
    );
  }

  private simular<T>(gerar: () => T): Observable<T> {
    return defer(() => of(gerar())).pipe(delay(this.latencia));
  }
}

const naoEncontrado = (message: string): HttpErrorResponse =>
  new HttpErrorResponse({ status: 404, error: { code: 'not_found', message } });

type ParametrosConsulta = Record<string, string | number | readonly string[]>;

/** Rede, anos e indicadores como na BE13/BE15: listas viram parâmetros repetidos. */
function parametrosDoRecorte(
  recorte: RecorteComparacaoAreaModel | RecorteMunicipioModel | undefined,
): ParametrosConsulta {
  if (!recorte) return {};
  return {
    ...(recorte.rede_ensino.length ? { rede_ensino: recorte.rede_ensino } : {}),
    ano_inicio: recorte.ano_inicio,
    ano_fim: recorte.ano_fim,
    ...(recorte.indicadores?.length ? { indicadores: recorte.indicadores } : {}),
  };
}

/**
 * Rotas propostas para a BE23 e a BE24: as da infraestrutura (BE13/BE15) com o prefixo da área
 * e `indicadores` também na comparação da escola. As respostas têm o formato da BE13/BE15; os
 * tipos gerados fixam as chaves da infraestrutura, mas os mappers percorrem as chaves que a
 * resposta trouxer. Sem as rotas no OpenAPI, a chamada usa o HttpClient direto.
 */
export class AnaliseTemporalAreaApiFacade implements FonteAnaliseTemporal {
  constructor(
    private readonly config: ConfigAreaAnaliseTemporal,
    private readonly filtros: FonteFiltrosArea,
    private readonly catalogo: InfraestruturaFacade,
    private readonly http: HttpClient,
    private readonly rootUrl: string,
  ) {}

  private get base(): string {
    return `${this.rootUrl}/${this.config.area}/analise-temporal`;
  }

  listarEscolasParaBusca(): Observable<EscolaBuscaModel[]> {
    return this.catalogo.listarEscolasParaBusca();
  }

  listarFiltros(): Observable<DadosFiltrosModel> {
    return this.filtros.listarFiltros();
  }

  obterComparacaoEscolaMunicipio(
    coEntidade: number,
    recorte?: RecorteComparacaoAreaModel,
  ): Observable<ComparacaoEscolaMunicipioModel> {
    return this.http
      .get<ComparacaoInfraestruturaResponse>(
        `${this.base}/escolas/${coEntidade}/comparacao-municipio`,
        { params: parametrosDoRecorte(recorte) },
      )
      .pipe(
        map(mapComparacaoEscolaMunicipioResponseToModel),
        catchError((erro: unknown) => throwError(() => mapComparacaoEscolaMunicipioErro(erro))),
      );
  }

  obterVisaoTemporalMunicipio(
    coMunicipio: number,
    recorte: RecorteMunicipioModel,
  ): Observable<VisaoTemporalMunicipioModel> {
    return this.http
      .get<VisaoTemporalMunicipioInfraestruturaResponse>(`${this.base}/municipios/${coMunicipio}`, {
        params: parametrosDoRecorte(recorte),
      })
      .pipe(
        map(mapVisaoTemporalMunicipioResponseToModel),
        catchError((erro: unknown) =>
          throwError(() => mapComparacaoEscolaMunicipioErro(erro, 'municipio')),
        ),
      );
  }
}

/**
 * Providers da rota de acessibilidade ou conectividade: a configuração da área e a fonte dos
 * dados. Com a flag da área ligada (`ANALISE_TEMPORAL_AREA_FICTICIA`), a fonte simula as rotas
 * de comparação e de visão Município e a tela avisa da prévia; desligada, consome a BE23/BE24.
 * `filtros` é a facade da área (`AcessibilidadeFacade` ou `ConectividadeFacade`), que lê os
 * anos e municípios da API.
 */
export function provideAnaliseTemporalDaArea(
  config: ConfigAreaAnaliseTemporal & { area: AreaComApiPropria },
  filtros: Type<FonteFiltrosArea>,
): Provider[] {
  const ficticia = () => inject(ANALISE_TEMPORAL_AREA_FICTICIA)[config.area];
  return [
    {
      provide: AREA_ANALISE_TEMPORAL,
      useFactory: () => (ficticia() ? config : { ...config, avisoFicticio: null }),
    },
    {
      provide: FONTE_ANALISE_TEMPORAL,
      useFactory: () =>
        ficticia()
          ? new AnaliseTemporalFicticiaFacade(
              config,
              inject(filtros),
              inject(InfraestruturaFacade),
              inject(LATENCIA_DADOS_FICTICIOS_MS),
            )
          : new AnaliseTemporalAreaApiFacade(
              config,
              inject(filtros),
              inject(InfraestruturaFacade),
              inject(HttpClient),
              inject(ApiConfiguration).rootUrl,
            ),
    },
  ];
}
