import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';

import { ApiConfiguration } from '../../../core/api/api-configuration';
import {
  gerarComparacaoAreaFicticia,
  gerarVisaoMunicipioAreaFicticia,
} from '../mocks/analise-temporal-area.mock';
import { EscolaBuscaModel } from '../models/infraestrutura.models';
import {
  AREA_ACESSIBILIDADE,
  AREA_ANALISE_TEMPORAL,
  AREA_CONECTIVIDADE,
  ConfigAreaAnaliseTemporal,
} from '../utils/area-analise-temporal';
import { AcessibilidadeFacade } from './acessibilidade.facade';
import {
  ANALISE_TEMPORAL_AREA_FICTICIA,
  AnaliseTemporalAreaApiFacade,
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

describe('AnaliseTemporalAreaApiFacade (proposta da BE23/BE24)', () => {
  const ROOT = 'http://api.teste';
  const catalogo = {
    listarEscolasParaBusca: () => of([ESCOLA]),
  } as unknown as InfraestruturaFacade;
  const filtros = { listarFiltros: () => of({ anos: [2022, 2023], metricas: [], municipios: [] }) };
  let http: HttpTestingController;

  const criarApi = (area: ConfigAreaAnaliseTemporal = AREA_ACESSIBILIDADE) => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    return TestBed.runInInjectionContext(
      () =>
        new AnaliseTemporalAreaApiFacade(area, filtros, catalogo, TestBed.inject(HttpClient), ROOT),
    );
  };

  afterEach(() => http.verify());

  it('pede a comparação da escola com o prefixo da área, rede, anos e indicadores', async () => {
    const api = criarApi();
    const recorte = {
      rede_ensino: ['Municipal' as const],
      ano_inicio: 2022,
      ano_fim: 2025,
      indicadores: ['in_acessibilidade_rampas', 'in_acessibilidade_elevador'],
    };
    const resposta = firstValueFrom(api.obterComparacaoEscolaMunicipio(15012345, recorte));
    const req = http.expectOne(
      (r) =>
        r.url === `${ROOT}/acessibilidade/analise-temporal/escolas/15012345/comparacao-municipio`,
    );
    expect(req.request.method).toBe('GET');
    expect(req.request.params.getAll('rede_ensino')).toEqual(['Municipal']);
    expect(req.request.params.get('ano_inicio')).toBe('2022');
    expect(req.request.params.get('ano_fim')).toBe('2025');
    expect(req.request.params.getAll('indicadores')).toEqual(recorte.indicadores);

    const corpo = gerarComparacaoAreaFicticia(
      {
        area: 'acessibilidade',
        indicadores: AREA_ACESSIBILIDADE.indicadores,
        semente: AREA_ACESSIBILIDADE.semente,
      },
      ESCOLA,
      recorte,
    );
    req.flush({ descricao: 'comparacao_acessibilidade_municipio', data: corpo });
    const comparacao = await resposta;
    // Os mappers da BE13 servem: percorrem as chaves de indicadores que a resposta trouxer.
    expect(comparacao.metodologia.indicadores).toEqual(recorte.indicadores);
    expect(Object.keys(comparacao.serie[0].composicao_escola)).toEqual(recorte.indicadores);
  });

  it('sem recorte nem indicadores, não manda parâmetros extras', async () => {
    const api = criarApi();
    const falha = firstValueFrom(api.obterComparacaoEscolaMunicipio(15012345));
    const req = http.expectOne(() => true);
    expect(req.request.params.keys()).toEqual([]);
    req.flush(null, { status: 503, statusText: 'Service Unavailable' });
    await expect(falha).rejects.toMatchObject({ codigo: 'warehouse_unavailable' });
  });

  it('pede a visão Município da área e traduz os erros como na infraestrutura', async () => {
    const api = criarApi(AREA_CONECTIVIDADE);
    const recorte = {
      rede_ensino: [],
      ano_inicio: 2022,
      ano_fim: 2025,
      indicadores: ['in_internet', 'in_tablet_aluno'],
    };
    const resposta = firstValueFrom(api.obterVisaoTemporalMunicipio(1501402, recorte));
    const req = http.expectOne(
      `${ROOT}/conectividade/analise-temporal/municipios/1501402?ano_inicio=2022&ano_fim=2025&indicadores=in_internet&indicadores=in_tablet_aluno`,
    );
    req.flush({
      descricao: 'visao_temporal_municipio_conectividade',
      data: gerarVisaoMunicipioAreaFicticia(
        {
          area: 'conectividade',
          indicadores: AREA_CONECTIVIDADE.indicadores,
          semente: AREA_CONECTIVIDADE.semente,
        },
        { co_municipio: 1501402, no_municipio: 'Belém' },
        recorte,
      ),
    });
    expect((await resposta).filtros.indicadores).toEqual(recorte.indicadores);

    const falha = firstValueFrom(api.obterVisaoTemporalMunicipio(1501402, recorte));
    http
      .expectOne(() => true)
      .flush({ code: 'not_found', message: 'x' }, { status: 404, statusText: 'Not Found' });
    await expect(falha).rejects.toMatchObject({
      codigo: 'not_found',
      mensagem: 'Município não encontrado na fonte consultada.',
    });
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
          useValue: { acessibilidade: ficticia, conectividade: true },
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

  it('com a flag desligada, consome a API da área e tira o aviso', () => {
    const { fonte, area } = montar(false);
    expect(fonte).toBeInstanceOf(AnaliseTemporalAreaApiFacade);
    expect(area.avisoFicticio).toBeNull();
    expect(area.indicadores).toEqual(AREA_ACESSIBILIDADE.indicadores);
  });
});
