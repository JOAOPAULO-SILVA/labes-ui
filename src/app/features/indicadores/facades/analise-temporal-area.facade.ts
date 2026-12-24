import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { InjectionToken, Provider, Type, inject } from '@angular/core';
import { Observable, defer, of, throwError } from 'rxjs';
import { catchError, delay, map, switchMap } from 'rxjs/operators';

import { environment } from '../../../../environments/environment';
import { ApiConfiguration } from '../../../core/api/api-configuration';
import { mapComparacaoAcessibilidadeResponse } from '../mappers/acessibilidade-temporal.mapper';
import { mapComparacaoEscolaMunicipioErro } from '../mappers/infraestrutura.mapper';
import {
  gerarComparacaoAreaFicticia,
  gerarVisaoMunicipioAreaFicticia,
} from '../mocks/analise-temporal-area.mock';
import { ComparacaoAcessibilidadeResponseDto } from '../models/acessibilidade-temporal.contrato';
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
 * Recorte da comparação da escola. `indicadores` só vale quando a área tem seletor
 * (`seletorEscola`); ausente, o índice usa todos os indicadores da área, como na BE13 e na BE23.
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

/** Áreas cuja análise temporal depende de uma API própria: a BE23. */
export type AreaComApiPropria = Exclude<AreaAnaliseTemporal, 'infraestrutura'>;

/**
 * `true` enquanto a BE23 não for conferida no Render: a área usa os dados simulados e mostra o
 * aviso de prévia. Com `false`, a aba da escola consome a BE23 (ver
 * `docs/contratos/acessibilidade-conectividade-be23-be24.md`).
 */
export const ANALISE_TEMPORAL_AREA_FICTICIA = new InjectionToken<
  Readonly<Record<AreaComApiPropria, boolean>>
>('ANALISE_TEMPORAL_AREA_FICTICIA', {
  providedIn: 'root',
  factory: () => ({ acessibilidade: environment.acessibilidadeTemporalFicticia }),
});

/**
 * Acessibilidade com dados simulados: escolas do catálogo local, anos e municípios do
 * `/filtros` da área e séries fictícias (`mocks/analise-temporal-area.mock.ts`). Serve às duas
 * abas com a flag ligada e, com ela desligada, à visão Município, que a BE23 não tem. Os erros
 * seguem o formato da infraestrutura (`ErroComparacaoMunicipioModel`).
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

/**
 * BE23 (#120): a comparação da escola vem da API; a visão Município continua simulada, porque a
 * BE23 não publicou essa rota. A BE23 não recebe `indicadores` (o índice usa sempre as 15
 * métricas) nem `pibid`; a rede vai repetida, como na BE13. Sem a rota no OpenAPI do front, a
 * chamada usa o HttpClient direto.
 */
export class AnaliseTemporalAcessibilidadeApiFacade implements FonteAnaliseTemporal {
  constructor(
    private readonly simulada: AnaliseTemporalFicticiaFacade,
    private readonly http: HttpClient,
    private readonly rootUrl: string,
  ) {}

  listarEscolasParaBusca(): Observable<EscolaBuscaModel[]> {
    return this.simulada.listarEscolasParaBusca();
  }

  listarFiltros(): Observable<DadosFiltrosModel> {
    return this.simulada.listarFiltros();
  }

  obterComparacaoEscolaMunicipio(
    coEntidade: number,
    recorte?: RecorteComparacaoAreaModel,
  ): Observable<ComparacaoEscolaMunicipioModel> {
    const params: Record<string, string | number | readonly string[]> = recorte
      ? {
          ...(recorte.rede_ensino.length ? { rede_ensino: recorte.rede_ensino } : {}),
          ano_inicio: recorte.ano_inicio,
          ano_fim: recorte.ano_fim,
        }
      : {};
    return this.http
      .get<ComparacaoAcessibilidadeResponseDto>(
        `${this.rootUrl}/acessibilidade/analise-temporal/escolas/${coEntidade}/comparacao-municipio`,
        { params },
      )
      .pipe(
        map(mapComparacaoAcessibilidadeResponse),
        catchError((erro: unknown) => throwError(() => mapComparacaoEscolaMunicipioErro(erro))),
      );
  }

  obterVisaoTemporalMunicipio(
    coMunicipio: number,
    recorte: RecorteMunicipioModel,
  ): Observable<VisaoTemporalMunicipioModel> {
    return this.simulada.obterVisaoTemporalMunicipio(coMunicipio, recorte);
  }
}

/**
 * Providers da rota de acessibilidade: a configuração da área e a fonte dos dados. Com a flag
 * ligada (`ANALISE_TEMPORAL_AREA_FICTICIA`), as duas abas são simuladas e avisam da prévia;
 * desligada, a aba da escola consome a BE23 e só a aba Município continua simulada (e avisando).
 * `filtros` é a facade da área (`AcessibilidadeFacade`), que lê os anos e municípios da API.
 */
export function provideAnaliseTemporalDaArea(
  config: ConfigAreaAnaliseTemporal & { area: AreaComApiPropria },
  filtros: Type<FonteFiltrosArea>,
): Provider[] {
  const ficticia = () => inject(ANALISE_TEMPORAL_AREA_FICTICIA)[config.area];
  return [
    {
      provide: AREA_ANALISE_TEMPORAL,
      useFactory: (): ConfigAreaAnaliseTemporal =>
        ficticia()
          ? config
          : { ...config, avisoFicticio: { ...config.avisoFicticio, escola: null } },
    },
    {
      provide: FONTE_ANALISE_TEMPORAL,
      useFactory: () => {
        const simulada = new AnaliseTemporalFicticiaFacade(
          config,
          inject(filtros),
          inject(InfraestruturaFacade),
          inject(LATENCIA_DADOS_FICTICIOS_MS),
        );
        return ficticia()
          ? simulada
          : new AnaliseTemporalAcessibilidadeApiFacade(
              simulada,
              inject(HttpClient),
              inject(ApiConfiguration).rootUrl,
            );
      },
    },
  ];
}
