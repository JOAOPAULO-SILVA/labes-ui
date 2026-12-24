import { HttpClient } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import { Observable, defer, forkJoin, of, throwError } from 'rxjs';
import { catchError, delay, map, shareReplay } from 'rxjs/operators';

import { environment } from '../../../../environments/environment';
import { ApiConfiguration } from '../../../core/api/api-configuration';
import {
  NomeMunicipio,
  mapErroExplorador,
  mapExploradorGastos,
  mapSerieExplorador,
} from '../mappers/gastos-explorador.mapper';
import { MUNICIPIOS_SIE } from '../mocks/distorcao-idade-serie.mock';
import { gerarComparacaoMunicipiosFicticia } from '../mocks/gastos-explorador.mock';
import { MunicipioGastosModel } from '../models/gastos-educacao.models';
import {
  ComparacaoMunicipalGastosResponseDto,
  ParametrosComparacaoMunicipiosDto,
} from '../models/gastos-explorador.contrato';
import {
  ANOS_EXPLORADOR,
  ConsultaExploradorModel,
  ConsultaSerieExploradorModel,
  ESTAGIO_EXPLORADOR,
  ExploradorGastosModel,
  SerieExploradorModel,
} from '../models/gastos-explorador.models';
import { LATENCIA_DADOS_FICTICIOS_MS } from './distorcao-idade-serie.facade';
import { GastosEducacaoFacade } from './gastos-educacao.facade';

/**
 * Explorador de despesas (FE25/FE26): com `true`, a tela usa dados simulados no formato da BE22
 * (#117), com o aviso de prévia; com `false`, consulta `GET /gastos-educacao/comparacao-municipios`.
 * O padrão vem de `environment.gastosExploradorFicticio`.
 */
export const GASTOS_EXPLORADOR_DADOS_FICTICIOS = new InjectionToken<boolean>(
  'GASTOS_EXPLORADOR_DADOS_FICTICIOS',
  { providedIn: 'root', factory: () => environment.gastosExploradorFicticio },
);

const nomeMunicipio: NomeMunicipio = (codigo) =>
  MUNICIPIOS_SIE.find((m) => m.co_municipio === codigo)?.no_municipio ?? '';

/** Respostas guardadas: a tabela e a série pedem os mesmos exercícios. */
const LIMITE_CACHE = 24;

/** H4 #110: compara dois municípios e as referências regional e do SIE por função e subfunção. */
@Injectable({ providedIn: 'root' })
export class GastosExploradorFacade {
  private readonly latencia = inject(LATENCIA_DADOS_FICTICIOS_MS);
  private readonly http = inject(HttpClient);
  private readonly apiConfig = inject(ApiConfiguration);
  private readonly gastos = inject(GastosEducacaoFacade);
  private readonly ficticio = inject(GASTOS_EXPLORADOR_DADOS_FICTICIOS);
  private readonly cache = new Map<string, Observable<ComparacaoMunicipalGastosResponseDto>>();

  /** A tela avisa da prévia desde a abertura, antes de qualquer consulta. */
  readonly usaDadosFicticios = this.ficticio;

  /** Os municípios do SIE, os mesmos das demais visões de gastos. */
  listarMunicipios(): Observable<MunicipioGastosModel[]> {
    return this.gastos.listarMunicipios();
  }

  /** FE25 (#118): a tabela do exercício, na medida escolhida. */
  obterExplorador(consulta: ConsultaExploradorModel): Observable<ExploradorGastosModel> {
    return this.comparacao(consulta.principal, consulta.comparado, consulta.ano).pipe(
      map((dto) => mapExploradorGastos(dto, consulta, this.ficticio, nomeMunicipio)),
      catchError((erro: unknown) => throwError(() => mapErroExplorador(erro))),
    );
  }

  /**
   * FE26 (#119): a evolução de uma conta nos exercícios auditados (2022–2025). A BE22 responde
   * um exercício por vez, com as sete contas: trocar a linha ou a medida reaproveita as respostas.
   */
  obterSerie(consulta: ConsultaSerieExploradorModel): Observable<SerieExploradorModel> {
    return forkJoin(
      ANOS_EXPLORADOR.map((ano) => this.comparacao(consulta.principal, consulta.comparado, ano)),
    ).pipe(
      map((respostas) => mapSerieExplorador(respostas, consulta, this.ficticio, nomeMunicipio)),
      catchError((erro: unknown) => throwError(() => mapErroExplorador(erro))),
    );
  }

  /** `GET /gastos-educacao/comparacao-municipios` (BE22), uma vez por recorte; falhas não ficam guardadas. */
  private comparacao(
    principal: number,
    comparado: number,
    exercicio: number,
  ): Observable<ComparacaoMunicipalGastosResponseDto> {
    const params: ParametrosComparacaoMunicipiosDto = {
      co_municipio_a: principal,
      co_municipio_b: comparado,
      exercicio,
      estagio: ESTAGIO_EXPLORADOR,
    };
    const chave = JSON.stringify(params);
    const guardada = this.cache.get(chave);
    if (guardada) return guardada;

    // Só aqui a facade escolhe entre a API e os dados simulados; os dois têm o mesmo formato.
    // Sem a BE22 no OpenAPI do front, a chamada real usa o HttpClient direto, como a FE23 fez
    // antes da BE20.
    const origem = this.ficticio
      ? defer(() => of(gerarComparacaoMunicipiosFicticia(params))).pipe(delay(this.latencia))
      : this.http.get<ComparacaoMunicipalGastosResponseDto>(
          `${this.apiConfig.rootUrl}/gastos-educacao/comparacao-municipios`,
          { params: { ...params } },
        );
    const resposta = origem.pipe(
      catchError((erro: unknown) => {
        this.cache.delete(chave);
        return throwError(() => erro);
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    if (this.cache.size >= LIMITE_CACHE) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(chave, resposta);
    return resposta;
  }
}
