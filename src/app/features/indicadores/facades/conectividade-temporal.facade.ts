import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import { Observable, defer, of, throwError } from 'rxjs';
import { catchError, delay, map, switchMap } from 'rxjs/operators';

import { environment } from '../../../../environments/environment';
import { ApiConfiguration } from '../../../core/api/api-configuration';
import {
  mapComparacaoConectividadeResponse,
  mapMunicipioConectividadeResponse,
} from '../mappers/conectividade-temporal.mapper';
import { mapComparacaoEscolaMunicipioErro } from '../mappers/infraestrutura.mapper';
import {
  gerarComparacaoConectividadeFicticia,
  gerarMunicipioConectividadeFicticio,
} from '../mocks/conectividade-temporal.mock';
import {
  ComparacaoConectividadeResponseDto,
  MunicipioConectividadeTemporalResponseDto,
  ParametrosConectividadeTemporalDto,
} from '../models/conectividade-temporal.contrato';
import {
  CHAVES_METRICAS_CONECTIVIDADE,
  ComparacaoEscolaConectividadeModel,
  MunicipioConectividadeModel,
  RecorteConectividadeModel,
} from '../models/conectividade-temporal.models';
import {
  DadosFiltrosModel,
  EscolaBuscaModel,
  ErroComparacaoMunicipioModel,
} from '../models/infraestrutura.models';
import { ConectividadeFacade } from './conectividade.facade';
import { LATENCIA_DADOS_FICTICIOS_MS } from './distorcao-idade-serie.facade';
import { InfraestruturaFacade } from './infraestrutura.facade';

/**
 * `true` enquanto a BE24 não for conferida no Render: as duas abas usam o mock no formato da
 * BE24 e mostram o aviso de prévia. Com `false`, consomem as rotas publicadas.
 */
export const CONECTIVIDADE_TEMPORAL_FICTICIA = new InjectionToken<boolean>(
  'CONECTIVIDADE_TEMPORAL_FICTICIA',
  { providedIn: 'root', factory: () => environment.conectividadeTemporalFicticia },
);

/** Anos usados se o `/filtros` de conectividade não responder. */
const ANOS_PADRAO = [2022, 2023, 2024, 2025];

/**
 * Recorte → parâmetros da BE24. Rede e métricas vão repetidas; `pibid` só quando há recorte; com
 * todas as métricas marcadas, o parâmetro é omitido (a API usa as 17).
 */
export function parametrosConectividade(
  recorte: RecorteConectividadeModel,
): ParametrosConectividadeTemporalDto {
  const todas =
    recorte.indicadores.length === CHAVES_METRICAS_CONECTIVIDADE.length &&
    CHAVES_METRICAS_CONECTIVIDADE.every((m) => recorte.indicadores.includes(m));
  return {
    ...(recorte.rede_ensino.length ? { rede_ensino: [...recorte.rede_ensino] } : {}),
    ...(recorte.pibid !== null ? { pibid: recorte.pibid } : {}),
    ano_inicio: recorte.ano_inicio,
    ano_fim: recorte.ano_fim,
    ...(todas ? {} : { indicadores: [...recorte.indicadores] }),
  };
}

type ParametrosHttp = Record<string, string | number | boolean | readonly string[]>;

const paraHttp = (p: ParametrosConectividadeTemporalDto): ParametrosHttp =>
  Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)) as ParametrosHttp;

const naoEncontrado = (message: string): HttpErrorResponse =>
  new HttpErrorResponse({ status: 404, error: { code: 'not_found', message } });

/**
 * Análise temporal de conectividade (FE29, FE30) sobre a BE24 (#123). Os erros saem no formato
 * da infraestrutura (`ErroComparacaoMunicipioModel`), com os textos da REQ07.
 */
@Injectable({ providedIn: 'root' })
export class ConectividadeTemporalFacade {
  private readonly http = inject(HttpClient);
  private readonly rootUrl = inject(ApiConfiguration).rootUrl;
  private readonly catalogo = inject(InfraestruturaFacade);
  private readonly filtros = inject(ConectividadeFacade);
  private readonly latencia = inject(LATENCIA_DADOS_FICTICIOS_MS);
  readonly ficticia = inject(CONECTIVIDADE_TEMPORAL_FICTICIA);

  private get base(): string {
    return `${this.rootUrl}/conectividade/analise-temporal`;
  }

  listarEscolasParaBusca(): Observable<EscolaBuscaModel[]> {
    return this.catalogo.listarEscolasParaBusca();
  }

  /** Anos e municípios do `/filtros?painel=conectividade`; sem anos, o período padrão. */
  listarFiltros(): Observable<DadosFiltrosModel> {
    return this.filtros
      .listarFiltros()
      .pipe(map((f) => (f.anos.length ? f : { ...f, anos: [...ANOS_PADRAO] })));
  }

  obterMunicipio(
    municipio: { codigo: number; nome: string },
    recorte: RecorteConectividadeModel,
  ): Observable<MunicipioConectividadeModel> {
    const params = parametrosConectividade(recorte);
    const resposta$ = this.ficticia
      ? this.simular(() =>
          gerarMunicipioConectividadeFicticio(
            { co_municipio: municipio.codigo, no_municipio: municipio.nome },
            params,
          ),
        )
      : this.http.get<MunicipioConectividadeTemporalResponseDto>(
          `${this.base}/municipios/${municipio.codigo}`,
          { params: paraHttp(params) },
        );
    return resposta$.pipe(
      map(mapMunicipioConectividadeResponse),
      catchError((erro: unknown) =>
        throwError(
          (): ErroComparacaoMunicipioModel => mapComparacaoEscolaMunicipioErro(erro, 'municipio'),
        ),
      ),
    );
  }

  obterComparacaoEscola(
    coEntidade: number,
    recorte: RecorteConectividadeModel,
  ): Observable<ComparacaoEscolaConectividadeModel> {
    const params = parametrosConectividade(recorte);
    const resposta$ = this.ficticia
      ? this.catalogo.listarEscolasParaBusca().pipe(
          switchMap((escolas) =>
            this.simular(() => {
              const escola = escolas.find((e) => e.co_entidade === coEntidade);
              if (!escola) throw naoEncontrado('Escola não encontrada no catálogo do SIE.');
              return gerarComparacaoConectividadeFicticia(escola, params);
            }),
          ),
        )
      : this.http.get<ComparacaoConectividadeResponseDto>(
          `${this.base}/escolas/${coEntidade}/comparacao-municipio`,
          { params: paraHttp(params) },
        );
    return resposta$.pipe(
      map(mapComparacaoConectividadeResponse),
      catchError((erro: unknown) =>
        throwError((): ErroComparacaoMunicipioModel => mapComparacaoEscolaMunicipioErro(erro)),
      ),
    );
  }

  private simular<T>(gerar: () => T): Observable<T> {
    return defer(() => of(gerar())).pipe(delay(this.latencia));
  }
}
