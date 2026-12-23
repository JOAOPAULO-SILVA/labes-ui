import { HttpErrorResponse } from '@angular/common/http';
import { InjectionToken, Provider, Type, inject } from '@angular/core';
import { Observable, defer, of, throwError } from 'rxjs';
import { catchError, delay, map, switchMap } from 'rxjs/operators';

import { mapComparacaoEscolaMunicipioErro } from '../mappers/infraestrutura.mapper';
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
  ConfigAreaAnaliseTemporal,
} from '../utils/area-analise-temporal';
import { LATENCIA_DADOS_FICTICIOS_MS } from './distorcao-idade-serie.facade';
import { InfraestruturaFacade } from './infraestrutura.facade';

/** O que as telas da análise temporal (escola, município, comparação múltipla) consomem. */
export interface FonteAnaliseTemporal {
  listarEscolasParaBusca(): Observable<EscolaBuscaModel[]>;
  listarFiltros(): Observable<DadosFiltrosModel>;
  obterComparacaoEscolaMunicipio(
    coEntidade: number,
    recorte?: RecorteTemporalModel,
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
    recorte?: RecorteTemporalModel,
  ): Observable<ComparacaoEscolaMunicipioModel> {
    const efetivo: RecorteTemporalModel = recorte ?? {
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
 * Providers da rota de uma área com dados fictícios: a configuração da área e a fonte que
 * simula as rotas de comparação e de visão Município. `filtros` é a facade da área
 * (`AcessibilidadeFacade` ou `ConectividadeFacade`), que lê os anos e municípios da API.
 */
export function provideAnaliseTemporalFicticia(
  config: ConfigAreaAnaliseTemporal,
  filtros: Type<FonteFiltrosArea>,
): Provider[] {
  return [
    { provide: AREA_ANALISE_TEMPORAL, useValue: config },
    {
      provide: FONTE_ANALISE_TEMPORAL,
      useFactory: () =>
        new AnaliseTemporalFicticiaFacade(
          config,
          inject(filtros),
          inject(InfraestruturaFacade),
          inject(LATENCIA_DADOS_FICTICIOS_MS),
        ),
    },
  ];
}
