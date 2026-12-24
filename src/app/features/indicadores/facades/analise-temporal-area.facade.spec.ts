import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';

import { ApiConfiguration } from '../../../core/api/api-configuration';
import amostraBe23 from '../mocks/amostra-be23-acessibilidade-escola.json';
import { EscolaBuscaModel } from '../models/infraestrutura.models';
import { AREA_ACESSIBILIDADE, AREA_ANALISE_TEMPORAL } from '../utils/area-analise-temporal';
import { AcessibilidadeFacade } from './acessibilidade.facade';
import {
  ANALISE_TEMPORAL_AREA_FICTICIA,
  AnaliseTemporalAcessibilidadeApiFacade,
  AnaliseTemporalFicticiaFacade,
  FONTE_ANALISE_TEMPORAL,
  provideAnaliseTemporalDaArea,
} from './analise-temporal-area.facade';
import { InfraestruturaFacade } from './infraestrutura.facade';

const ESCOLA: EscolaBuscaModel = {
  co_entidade: 15012345,
  nome: 'EMEF Exemplo',
  municipio: 'Belém',
  codigoMunicipio: 1501402,
  dependencia: 'Municipal',
  localizacao: null,
};

const criar = (anos: number[] = []) =>
  new AnaliseTemporalFicticiaFacade(
    AREA_ACESSIBILIDADE,
    { listarFiltros: () => of({ anos, metricas: [], municipios: [] }) },
    { listarEscolasParaBusca: () => of([ESCOLA]) } as unknown as InfraestruturaFacade,
    0,
  );

describe('AnaliseTemporalFicticiaFacade', () => {
  it('usa os anos do /filtros da área e, sem eles, os anos fictícios', async () => {
    expect((await firstValueFrom(criar([2023, 2024]).listarFiltros())).anos).toEqual([2023, 2024]);
    expect((await firstValueFrom(criar().listarFiltros())).anos).toEqual([2022, 2023, 2024, 2025]);
  });

  it('gera a comparação da escola com os indicadores da área', async () => {
    const comparacao = await firstValueFrom(criar().obterComparacaoEscolaMunicipio(15012345));
    expect(comparacao.escola.no_entidade).toBe('EMEF Exemplo');
    expect(comparacao.municipio.no_municipio).toBe('Belém');
    expect(comparacao.metodologia.indicadores).toEqual([...AREA_ACESSIBILIDADE.indicadores]);
  });

  it('escola ou município fora do catálogo viram not_found', async () => {
    await expect(firstValueFrom(criar().obterComparacaoEscolaMunicipio(1))).rejects.toMatchObject({
      codigo: 'not_found',
    });
    await expect(
      firstValueFrom(
        criar().obterVisaoTemporalMunicipio(9999999, {
          rede_ensino: [],
          ano_inicio: 2022,
          ano_fim: 2025,
          indicadores: ['in_acessibilidade_rampas'],
        }),
      ),
    ).rejects.toMatchObject({ codigo: 'not_found' });
  });

  it('a visão Município usa o nome do município do catálogo', async () => {
    const visao = await firstValueFrom(
      criar().obterVisaoTemporalMunicipio(1501402, {
        rede_ensino: [],
        ano_inicio: 2022,
        ano_fim: 2025,
        indicadores: ['in_acessibilidade_rampas'],
      }),
    );
    expect(visao.municipio).toEqual({ co_municipio: 1501402, no_municipio: 'Belém' });
    expect(visao.serie).toHaveLength(4);
  });
});

describe('AnaliseTemporalAcessibilidadeApiFacade (BE23)', () => {
  const ROOT = 'http://api.teste';
  let http: HttpTestingController;

  const criarApi = () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    return new AnaliseTemporalAcessibilidadeApiFacade(criar(), TestBed.inject(HttpClient), ROOT);
  };

  afterEach(() => http.verify());

  it('pede a BE23 com rede e anos, sem indicadores, e mapeia a resposta real', async () => {
    const api = criarApi();
    const recorte = {
      rede_ensino: ['Municipal' as const],
      ano_inicio: 2023,
      ano_fim: 2025,
      indicadores: ['in_acessibilidade_rampas'],
    };
    const resposta = firstValueFrom(api.obterComparacaoEscolaMunicipio(15068293, recorte));
    const req = http.expectOne(
      (r) =>
        r.url === `${ROOT}/acessibilidade/analise-temporal/escolas/15068293/comparacao-municipio`,
    );
    expect(req.request.method).toBe('GET');
    expect(req.request.params.getAll('rede_ensino')).toEqual(['Municipal']);
    expect(req.request.params.get('ano_inicio')).toBe('2023');
    expect(req.request.params.get('ano_fim')).toBe('2025');
    // A BE23 não aceita `indicadores`: o índice usa sempre as 15 métricas.
    expect(req.request.params.has('indicadores')).toBe(false);

    req.flush(amostraBe23);
    const comparacao = await resposta;
    expect(comparacao.metodologia.indicadores).toEqual([...AREA_ACESSIBILIDADE.indicadores]);
    expect(comparacao.municipio).toEqual({ co_municipio: 1502103, no_municipio: 'Cametá' });
  });

  it('sem recorte não manda parâmetros e traduz os erros como na infraestrutura', async () => {
    const api = criarApi();
    const falha = firstValueFrom(api.obterComparacaoEscolaMunicipio(15012345));
    const req = http.expectOne(() => true);
    expect(req.request.params.keys()).toEqual([]);
    req.flush({ code: 'internal_error', message: 'x' }, { status: 500, statusText: 'Erro' });
    await expect(falha).rejects.toMatchObject({ codigo: 'internal_error' });
  });

  it('a visão Município continua simulada, porque a BE23 não tem a rota', async () => {
    const api = criarApi();
    const visao = await firstValueFrom(
      api.obterVisaoTemporalMunicipio(1501402, {
        rede_ensino: [],
        ano_inicio: 2022,
        ano_fim: 2025,
        indicadores: ['in_acessibilidade_rampas'],
      }),
    );
    http.expectNone(() => true);
    expect(visao.metodologia.versao).toContain('ficticia');
  });
});

describe('provideAnaliseTemporalDaArea', () => {
  const montar = (ficticia: boolean) => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ApiConfiguration, useValue: { rootUrl: 'http://api.teste' } },
        { provide: AcessibilidadeFacade, useValue: { listarFiltros: () => of({ anos: [] }) } },
        { provide: InfraestruturaFacade, useValue: { listarEscolasParaBusca: () => of([]) } },
        {
          provide: ANALISE_TEMPORAL_AREA_FICTICIA,
          useValue: { acessibilidade: ficticia },
        },
        ...provideAnaliseTemporalDaArea(AREA_ACESSIBILIDADE, AcessibilidadeFacade),
      ],
    });
    return {
      fonte: TestBed.inject(FONTE_ANALISE_TEMPORAL),
      area: TestBed.inject(AREA_ANALISE_TEMPORAL),
    };
  };

  it('com a flag ligada, simula os dados e mantém o aviso de prévia', () => {
    const { fonte, area } = montar(true);
    expect(fonte).toBeInstanceOf(AnaliseTemporalFicticiaFacade);
    expect(area.avisoFicticio).toBe(AREA_ACESSIBILIDADE.avisoFicticio);
  });

  it('com a flag desligada, consome a BE23 na escola e só a aba Município avisa da prévia', () => {
    const { fonte, area } = montar(false);
    expect(fonte).toBeInstanceOf(AnaliseTemporalAcessibilidadeApiFacade);
    expect(area.avisoFicticio).toEqual({
      escola: null,
      municipio: AREA_ACESSIBILIDADE.avisoFicticio.municipio,
    });
    expect(area.indicadores).toEqual(AREA_ACESSIBILIDADE.indicadores);
  });
});
