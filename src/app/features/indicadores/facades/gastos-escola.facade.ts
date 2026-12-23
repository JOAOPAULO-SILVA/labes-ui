import { HttpClient } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import { Observable, defer, of, throwError } from 'rxjs';
import { catchError, delay, map, shareReplay, switchMap, take } from 'rxjs/operators';

import { environment } from '../../../../environments/environment';
import { ApiConfiguration } from '../../../core/api/api-configuration';
import { getComparacaoEscolaGastosEducacaoEscolasCoEntidadeComparacaoGet } from '../../../core/api/fn/gastos-educacao/get-comparacao-escola-gastos-educacao-escolas-co-entidade-comparacao-get';
import { mapComparacaoGastosEscola, mapErroGastosEscola } from '../mappers/gastos-escola.mapper';
import { gerarGastosEscolaFicticio } from '../mocks/gastos-escola.mock';
import {
  GastosEscolaResponseDto,
  ParametrosGastosEscola,
} from '../models/gastos-educacao.contrato';
import { MunicipioGastosModel } from '../models/gastos-educacao.models';
import {
  ComparacaoGastosEscolaModel,
  EscolaGastosModel,
  ParametrosGastosEscolaModel,
} from '../models/gastos-escola.models';
import { LATENCIA_DADOS_FICTICIOS_MS } from './distorcao-idade-serie.facade';
import { GastosEducacaoFacade } from './gastos-educacao.facade';
import { InfraestruturaFacade } from './infraestrutura.facade';

/**
 * Análise por Escola em Gastos com Educação (FE24): com `true`, a tela usa dados fictícios no
 * formato da BE21, com o aviso de prévia. Fica `true` até a BE21 (#115) chegar à main do
 * labes-api e ao Render. O padrão vem de `environment.gastosEscolaFicticia`.
 */
export const GASTOS_ESCOLA_DADOS_FICTICIOS = new InjectionToken<boolean>(
  'GASTOS_ESCOLA_DADOS_FICTICIOS',
  { providedIn: 'root', factory: () => environment.gastosEscolaFicticia },
);

/**
 * FE24 (#116): gastos municipais e regionais e o indicador de uma escola (H3 #109, BE21 #115).
 * As escolas do filtro são as da rede municipal no catálogo do SIE; a BE21 confirma a
 * elegibilidade (oferta de Ensino Fundamental) e responde 404 quando não há vínculo.
 */
@Injectable({ providedIn: 'root' })
export class GastosEscolaFacade {
  private readonly http = inject(HttpClient);
  private readonly apiConfig = inject(ApiConfiguration);
  private readonly catalogo = inject(InfraestruturaFacade);
  private readonly gastos = inject(GastosEducacaoFacade);
  private readonly latencia = inject(LATENCIA_DADOS_FICTICIOS_MS);
  private readonly ficticio = inject(GASTOS_ESCOLA_DADOS_FICTICIOS);

  /** A tela avisa da prévia desde a abertura, antes de qualquer consulta. */
  readonly usaDadosFicticios = this.ficticio;

  /** Escolas da rede municipal, lidas uma vez do catálogo. */
  private readonly escolasMunicipais$: Observable<EscolaGastosModel[]> = defer(() =>
    this.catalogo.listarEscolasParaBusca(),
  ).pipe(
    map((escolas) =>
      escolas
        .filter((e) => e.dependencia === 'Municipal' && e.codigoMunicipio !== null)
        .map((e) => ({ codigo: e.co_entidade, nome: e.nome, codigoMunicipio: e.codigoMunicipio! })),
    ),
    shareReplay({ bufferSize: 1, refCount: false }),
  );

  /** Os municípios do SIE, os mesmos da consulta anual. */
  listarMunicipios(): Observable<MunicipioGastosModel[]> {
    return this.gastos.listarMunicipios();
  }

  /** Escolas municipais do município, em ordem alfabética. */
  listarEscolas(coMunicipio: number): Observable<EscolaGastosModel[]> {
    return this.escolasMunicipais$.pipe(
      take(1),
      map((escolas) =>
        escolas
          .filter((e) => e.codigoMunicipio === coMunicipio)
          .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
      ),
    );
  }

  /** Série municipal, média regional e índice da escola no intervalo, ano a ano. */
  obterComparacao(filtros: ParametrosGastosEscolaModel): Observable<ComparacaoGastosEscolaModel> {
    const params: ParametrosGastosEscola = {
      co_entidade: filtros.coEntidade,
      ano_inicio: filtros.anoInicio,
      ano_fim: filtros.anoFim,
      conta: filtros.conta,
      indicador: filtros.indicador,
    };
    return this.consultar(params).pipe(
      map((dto) => mapComparacaoGastosEscola(dto, this.ficticio)),
      catchError((erro: unknown) => throwError(() => mapErroGastosEscola(erro))),
    );
  }

  /** `GET /gastos-educacao/escolas/{co_entidade}/comparacao` (BE21) ou o equivalente simulado. */
  private consultar(params: ParametrosGastosEscola): Observable<GastosEscolaResponseDto> {
    if (!this.ficticio) {
      return getComparacaoEscolaGastosEducacaoEscolasCoEntidadeComparacaoGet(
        this.http,
        this.apiConfig.rootUrl,
        params,
      ).pipe(map((resposta) => resposta.body));
    }
    return this.escolasMunicipais$.pipe(
      take(1),
      switchMap((escolas) => {
        const escola = escolas.find((e) => e.codigo === params.co_entidade);
        const doMunicipio = escola
          ? escolas.filter((e) => e.codigoMunicipio === escola.codigoMunicipio).map((e) => e.codigo)
          : [];
        return defer(() => of(gerarGastosEscolaFicticio(params, escola, doMunicipio))).pipe(
          delay(this.latencia),
        );
      }),
    );
  }
}
