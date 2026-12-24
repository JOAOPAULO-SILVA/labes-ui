import { HttpClient } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import { Observable, defer, of, throwError } from 'rxjs';
import { catchError, delay, map, shareReplay, switchMap, take } from 'rxjs/operators';

import { environment } from '../../../../environments/environment';
import { ApiConfiguration } from '../../../core/api/api-configuration';
import { getComparacaoEscolaGastosEducacaoEscolasCoEntidadeComparacaoGet } from '../../../core/api/fn/gastos-educacao/get-comparacao-escola-gastos-educacao-escolas-co-entidade-comparacao-get';
import { getEscolasElegiveisGastosEducacaoMunicipiosCoMunicipioEscolasGet } from '../../../core/api/fn/gastos-educacao/get-escolas-elegiveis-gastos-educacao-municipios-co-municipio-escolas-get';
import {
  mapComparacaoGastosEscola,
  mapErroEscolasElegiveis,
  mapErroGastosEscola,
  mapEscolasElegiveis,
} from '../mappers/gastos-escola.mapper';
import {
  EscolaFicticiaGastos,
  gerarEscolasElegiveisFicticias,
  gerarGastosEscolaFicticio,
} from '../mocks/gastos-escola.mock';
import {
  EscolasElegiveisResponseDto,
  GastosEscolaResponseDto,
  ParametrosEscolasElegiveis,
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
 * formato da BE21, com o aviso de prévia. A BE21 (#115) já está na main do labes-api e no Render,
 * então o padrão (`environment.gastosEscolaFicticia`) é `false`.
 */
export const GASTOS_ESCOLA_DADOS_FICTICIOS = new InjectionToken<boolean>(
  'GASTOS_ESCOLA_DADOS_FICTICIOS',
  { providedIn: 'root', factory: () => environment.gastosEscolaFicticia },
);

/**
 * FE24 (#116): gastos municipais e regionais e o indicador de uma escola (H3 #109, BE21 #115).
 * O seletor traz as escolas municipais com Ensino Fundamental em pelo menos um ano do período,
 * com os anos de vínculo; a comparação responde 404 para escola sem vínculo no período.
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

  /** Só nos dados fictícios: escolas da rede municipal, lidas uma vez do catálogo do mapa. */
  private readonly escolasMunicipais$: Observable<EscolaFicticiaGastos[]> = defer(() =>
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

  /** Escolas elegíveis do município no período, em ordem alfabética, com os anos de vínculo. */
  listarEscolas(
    coMunicipio: number,
    anoInicio: number,
    anoFim: number,
  ): Observable<EscolaGastosModel[]> {
    const params: ParametrosEscolasElegiveis = {
      co_municipio: coMunicipio,
      ano_inicio: anoInicio,
      ano_fim: anoFim,
    };
    return this.consultarEscolas(params).pipe(
      map((dto) => mapEscolasElegiveis(dto, coMunicipio)),
      catchError((erro: unknown) => throwError(() => mapErroEscolasElegiveis(erro))),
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

  /** `GET /gastos-educacao/municipios/{co_municipio}/escolas` (BE21) ou o equivalente simulado. */
  private consultarEscolas(
    params: ParametrosEscolasElegiveis,
  ): Observable<EscolasElegiveisResponseDto> {
    if (!this.ficticio) {
      return getEscolasElegiveisGastosEducacaoMunicipiosCoMunicipioEscolasGet(
        this.http,
        this.apiConfig.rootUrl,
        params,
      ).pipe(map((resposta) => resposta.body));
    }
    return this.escolasMunicipais$.pipe(
      take(1),
      switchMap((escolas) =>
        defer(() => of(gerarEscolasElegiveisFicticias(params, escolas))).pipe(delay(this.latencia)),
      ),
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
