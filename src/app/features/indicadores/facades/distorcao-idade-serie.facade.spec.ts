import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ApiConfiguration } from '../../../core/api/api-configuration';
import {
  ConsultaComparacaoDistorcao,
  INDICADORES_DISTORCAO_PADRAO,
  RecorteDistorcaoModel,
} from '../models/distorcao-idade-serie.models';
import { ErroComparacaoMunicipioModel } from '../models/infraestrutura.models';
import {
  DistorcaoIdadeSerieFacade,
  LATENCIA_DADOS_FICTICIOS_MS,
  DISTORCAO_DADOS_FICTICIOS,
} from './distorcao-idade-serie.facade';

const BELEM = 1501402;
const ABAETETUBA = 1500107;

const recorte = (parcial: Partial<RecorteDistorcaoModel> = {}): RecorteDistorcaoModel => ({
  anoInicio: 2022,
  anoFim: 2025,
  dependencia: 'Total',
  localizacao: 'Total',
  indicadores: INDICADORES_DISTORCAO_PADRAO,
  ...parcial,
});

async function erroDe(promessa: Promise<unknown>): Promise<ErroComparacaoMunicipioModel> {
  try {
    await promessa;
  } catch (erro) {
    return erro as ErroComparacaoMunicipioModel;
  }
  throw new Error('A consulta deveria ter falhado.');
}

describe('DistorcaoIdadeSerieFacade (dados fictícios no formato da BE16/BE17)', () => {
  let facade: DistorcaoIdadeSerieFacade;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LATENCIA_DADOS_FICTICIOS_MS, useValue: 0 },
        { provide: DISTORCAO_DADOS_FICTICIOS, useValue: true },
      ],
    });
    facade = TestBed.inject(DistorcaoIdadeSerieFacade);
  });

  it('lista os 22 municípios do SIE, os quatro anos e as dimensões', async () => {
    const catalogo = await firstValueFrom(facade.listarFiltros());
    expect(catalogo.municipios).toHaveLength(22);
    expect(catalogo.municipios[0].nome).toBe('Abaetetuba');
    expect(catalogo.anos).toEqual([2022, 2023, 2024, 2025]);
    expect(catalogo.dependencias).toContain('Pública');
    expect(catalogo.indicadores).toHaveLength(17);
    expect(catalogo.ficticio).toBe(true);
  });

  it('devolve uma série por indicador pedido, marcada como fictícia', async () => {
    const serie = await firstValueFrom(facade.obterSerieTemporal(BELEM, recorte()));
    expect(serie.municipio.nome).toBe('Belém');
    expect(serie.series.map((s) => s.indicador.chave)).toEqual([...INDICADORES_DISTORCAO_PADRAO]);
    expect(serie.series.every((s) => s.pontos.length === 4)).toBe(true);
    expect(serie.ficticio).toBe(true);
  });

  it('aceita o intervalo de dois anos inclusivos (2023–2024)', async () => {
    const serie = await firstValueFrom(
      facade.obterSerieTemporal(BELEM, recorte({ anoInicio: 2023, anoFim: 2024 })),
    );
    expect(serie.anos).toEqual([2023, 2024]);
  });

  it('é determinística: o mesmo recorte devolve os mesmos valores', async () => {
    const a = await firstValueFrom(facade.obterSerieTemporal(BELEM, recorte()));
    const b = await firstValueFrom(facade.obterSerieTemporal(BELEM, recorte()));
    expect(a.series).toEqual(b.series);
  });

  it('exercita os estados: série inteira sem registro, lacuna "--" e zero real', async () => {
    const federalRural = await firstValueFrom(
      facade.obterSerieTemporal(
        BELEM,
        recorte({
          dependencia: 'Federal',
          localizacao: 'Rural',
          indicadores: ['fundamental_total'],
        }),
      ),
    );
    expect(federalRural.series[0].pontos.every((p) => p.estado === 'sem_registro')).toBe(true);

    const abaetetuba = await firstValueFrom(
      facade.obterSerieTemporal(ABAETETUBA, recorte({ indicadores: ['medio_total'] })),
    );
    const pontos2023 = abaetetuba.series[0].pontos.find((p) => p.ano === 2023);
    expect(pontos2023).toEqual({ ano: 2023, valor: null, estado: 'nao_informado' });

    const privada = await firstValueFrom(
      facade.obterSerieTemporal(
        BELEM,
        recorte({ dependencia: 'Privada', indicadores: ['fundamental_1_ano'] }),
      ),
    );
    expect(privada.series[0].pontos.every((p) => p.valor === 0 && p.estado === 'disponivel')).toBe(
      true,
    );
  });

  it('município fora do recorte vira not_found com o texto da REQ07', async () => {
    const erro = await erroDe(firstValueFrom(facade.obterSerieTemporal(9999999, recorte())));
    expect(erro).toEqual({
      codigo: 'not_found',
      mensagem: 'Município não encontrado na fonte consultada.',
    });
  });

  it('intervalo de um ano vira validation_error com texto que não manda tentar de novo', async () => {
    const erro = await erroDe(
      firstValueFrom(facade.obterSerieTemporal(BELEM, recorte({ anoInicio: 2024, anoFim: 2024 }))),
    );
    expect(erro.codigo).toBe('validation_error');
    expect(erro.mensagem).toContain('pelo menos dois anos');
  });

  it('compara itens com uma consulta por item, na ordem pedida', async () => {
    const consulta: ConsultaComparacaoDistorcao = {
      modo: 'dependencias',
      indicador: 'fundamental_anos_finais',
      anoInicio: 2022,
      anoFim: 2025,
      itens: [BELEM, ABAETETUBA].map((co) => ({
        id: `municipio:${co}`,
        rotulo: String(co),
        coMunicipio: co,
        dependencia: 'Total' as const,
        localizacao: 'Total' as const,
      })),
    };
    const comparacao = await firstValueFrom(facade.obterComparacao(consulta));
    expect(comparacao.series.map((s) => s.municipio.nome)).toEqual(['Belém', 'Abaetetuba']);
    expect(comparacao.indicador.chave).toBe('fundamental_anos_finais');
    expect(comparacao.ficticio).toBe(true);
  });

  it('comparação sem itens falha em vez de ficar carregando', async () => {
    const erro = await erroDe(
      firstValueFrom(
        facade.obterComparacao({
          modo: 'dependencias',
          indicador: 'fundamental_total',
          anoInicio: 2022,
          anoFim: 2025,
          itens: [],
        }),
      ),
    );
    expect(erro.codigo).toBe('validation_error');
  });
});

describe('DistorcaoIdadeSerieFacade (BE16 — visão geral, FE18)', () => {
  const ROOT = 'http://api.teste';
  let facade: DistorcaoIdadeSerieFacade;
  let http: HttpTestingController;

  const FONTE_API = {
    nome: 'INEP — Indicadores Educacionais: Taxas de Distorção Idade-Série (municípios)',
    url: 'https://www.gov.br/inep',
    anos_referencia: [2022, 2023, 2024, 2025],
    data_carga: '2026-11-30',
  };
  const METODOLOGIA_API = {
    versao: 'distorcao-idade-serie-v1-provisoria' as const,
    homologada: false,
    definicao: 'Definição.',
    precisao_casas_decimais: 1,
    avisos: [],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DISTORCAO_DADOS_FICTICIOS, useValue: false },
      ],
    });
    TestBed.inject(ApiConfiguration).rootUrl = ROOT;
    facade = TestBed.inject(DistorcaoIdadeSerieFacade);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lê o catálogo oficial de /distorcao-idade-serie/filtros (não fictício)', async () => {
    const resultado = firstValueFrom(facade.listarFiltrosVisaoGeral());
    http.expectOne(`${ROOT}/distorcao-idade-serie/filtros`).flush({
      descricao: 'filtros_distorcao_idade_serie',
      data: {
        municipios: [
          { co_municipio: 1501402, no_municipio: 'Belém' },
          { co_municipio: ABAETETUBA, no_municipio: 'Abaetetuba' },
        ],
        anos: [2025, 2022, 2023, 2024],
        dependencias: ['Total', 'Municipal'],
        localizacoes: ['Total', 'Urbana', 'Rural'],
        indicadores: [
          {
            chave: 'fundamental_total',
            rotulo: 'Ensino Fundamental — total',
            etapa: 'fundamental',
            nivel: 'etapa',
            ordem: 1,
            campo_inep: 'FUN_CAT_0',
          },
        ],
        fonte: FONTE_API,
      },
    });

    const catalogo = await resultado;
    expect(catalogo.ficticio).toBe(false);
    expect(catalogo.municipios.map((m) => m.nome)).toEqual(['Abaetetuba', 'Belém']);
    expect(catalogo.anos).toEqual([2022, 2023, 2024, 2025]);
    expect(catalogo.dependencias).toEqual(['Total', 'Municipal']);
    expect(catalogo.fonte.dataCarga).toBe('2026-11-30');
  });

  it('envia o recorte da visão geral e devolve as 17 medidas na ordem do catálogo', async () => {
    const resultado = firstValueFrom(
      facade.obterVisaoGeral(ABAETETUBA, {
        ano: 2024,
        dependencia: 'Pública',
        localizacao: 'Rural',
      }),
    );
    const req = http.expectOne(
      (r) => r.url === `${ROOT}/distorcao-idade-serie/municipios/${ABAETETUBA}`,
    );
    expect(req.request.params.get('ano')).toBe('2024');
    expect(req.request.params.get('dependencia')).toBe('Pública');
    expect(req.request.params.get('localizacao')).toBe('Rural');
    expect(req.request.params.has('indicadores')).toBe(false);
    req.flush({
      descricao: 'visao_geral_distorcao_idade_serie_municipio',
      data: {
        municipio: { co_municipio: ABAETETUBA, no_municipio: 'Abaetetuba' },
        filtros: {
          ano: 2024,
          dependencia: 'Pública',
          localizacao: 'Rural',
          indicadores: ['fundamental_total', 'medio_total'],
        },
        taxas: [
          {
            indicador: 'medio_total',
            taxa_percentual: null,
            estado: 'nao_informado',
            valor_original: '--',
            proveniencia: null,
          },
          {
            indicador: 'fundamental_total',
            taxa_percentual: 0,
            estado: 'disponivel',
            valor_original: '0.0',
            proveniencia: null,
          },
        ],
        fonte: FONTE_API,
        metodologia: METODOLOGIA_API,
      },
    });

    const visao = await resultado;
    expect(visao.ano).toBe(2024);
    expect(visao.dependencia).toBe('Pública');
    expect(visao.taxas).toHaveLength(17);
    expect(visao.taxas[0]).toEqual(expect.objectContaining({ valor: 0, estado: 'disponivel' }));
    expect(visao.taxas[0].indicador.chave).toBe('fundamental_total');
    const medio = visao.taxas.find((t) => t.indicador.chave === 'medio_total')!;
    expect([medio.valor, medio.estado]).toEqual([null, 'nao_informado']);
    const serie = visao.taxas.find((t) => t.indicador.chave === 'fundamental_1_ano')!;
    expect([serie.valor, serie.estado]).toEqual([null, 'sem_registro']);
  });

  it('sem ano, deixa a API escolher o último exercício', () => {
    facade
      .obterVisaoGeral(ABAETETUBA, { ano: null, dependencia: 'Total', localizacao: 'Total' })
      .subscribe({ error: () => undefined });
    const req = http.expectOne((r) => r.url.endsWith(`/municipios/${ABAETETUBA}`));
    expect(req.request.params.has('ano')).toBe(false);
    req.flush(null, { status: 503, statusText: 'Service Unavailable' });
  });

  it.each([
    [
      404,
      { code: 'not_found', message: 'x' },
      'not_found',
      'Município ou recorte não encontrado na base de Distorção Idade-Série.',
    ],
    [
      422,
      { detail: [{ msg: 'x' }] },
      'validation_error',
      'Falha na requisição. Por favor, tente novamente.',
    ],
    [
      503,
      { code: 'warehouse_unavailable', message: 'x' },
      'warehouse_unavailable',
      'Erro ao carregar os dados. A fonte de dados está indisponível.',
    ],
    [
      500,
      { code: 'internal_error', message: 'x' },
      'internal_error',
      'Erro ao carregar os dados. A fonte de dados está indisponível.',
    ],
  ])('erro %i vira a mensagem da REQ08', async (status, corpo, codigo, mensagem) => {
    const resultado = firstValueFrom(
      facade.obterVisaoGeral(ABAETETUBA, { ano: 2025, dependencia: 'Total', localizacao: 'Total' }),
    );
    http
      .expectOne((r) => r.url.endsWith(`/municipios/${ABAETETUBA}`))
      .flush(corpo, { status, statusText: 'Erro' });
    expect(await erroDe(resultado)).toEqual({ codigo, mensagem });
  });

  it('cancela a requisição HTTP ao cancelar a inscrição', () => {
    const inscricao = facade
      .obterVisaoGeral(ABAETETUBA, { ano: 2025, dependencia: 'Total', localizacao: 'Total' })
      .subscribe();
    const req = http.expectOne((r) => r.url.endsWith(`/municipios/${ABAETETUBA}`));
    inscricao.unsubscribe();
    expect(req.cancelled).toBe(true);
  });
});

describe('DistorcaoIdadeSerieFacade (FE18 com dados fictícios)', () => {
  let facade: DistorcaoIdadeSerieFacade;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LATENCIA_DADOS_FICTICIOS_MS, useValue: 0 },
        { provide: DISTORCAO_DADOS_FICTICIOS, useValue: true },
      ],
    });
    facade = TestBed.inject(DistorcaoIdadeSerieFacade);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('não chama a API e marca catálogo e visão como fictícios', async () => {
    const catalogo = await firstValueFrom(facade.listarFiltrosVisaoGeral());
    expect(catalogo.ficticio).toBe(true);
    expect(catalogo.municipios).toHaveLength(22);

    const visao = await firstValueFrom(
      facade.obterVisaoGeral(ABAETETUBA, { ano: null, dependencia: 'Total', localizacao: 'Total' }),
    );
    expect(visao.ficticio).toBe(true);
    expect(visao.ano).toBe(2025);
    expect(visao.taxas).toHaveLength(17);
  });

  it('usa as mesmas taxas da análise temporal fictícia para o mesmo recorte', async () => {
    const visao = await firstValueFrom(
      facade.obterVisaoGeral(ABAETETUBA, {
        ano: 2024,
        dependencia: 'Pública',
        localizacao: 'Urbana',
      }),
    );
    const serie = await firstValueFrom(
      facade.obterSerieTemporal(
        ABAETETUBA,
        recorte({ anoInicio: 2023, anoFim: 2024, dependencia: 'Pública', localizacao: 'Urbana' }),
      ),
    );
    const ponto2024 = serie.series
      .find((s) => s.indicador.chave === 'fundamental_total')!
      .pontos.find((p) => p.ano === 2024)!;
    const taxa = visao.taxas.find((t) => t.indicador.chave === 'fundamental_total')!;
    expect(taxa.valor).toBe(ponto2024.valor);
  });

  it('exercita os estados: zero, não informado e sem registro', async () => {
    const privada = await firstValueFrom(
      facade.obterVisaoGeral(ABAETETUBA, {
        ano: 2025,
        dependencia: 'Privada',
        localizacao: 'Total',
      }),
    );
    const t = (chave: string) => privada.taxas.find((x) => x.indicador.chave === chave)!;
    expect([t('fundamental_1_ano').valor, t('fundamental_1_ano').estado]).toEqual([
      0,
      'disponivel',
    ]);
    expect(t('medio_4_serie').estado).toBe('nao_informado');

    const federalRural = await firstValueFrom(
      facade.obterVisaoGeral(ABAETETUBA, {
        ano: 2025,
        dependencia: 'Federal',
        localizacao: 'Rural',
      }),
    );
    expect(federalRural.taxas.every((x) => x.estado === 'sem_registro')).toBe(true);
  });

  it('município fora do recorte vira o 404 da REQ08', async () => {
    const erro = await erroDe(
      firstValueFrom(
        facade.obterVisaoGeral(9999999, { ano: 2025, dependencia: 'Total', localizacao: 'Total' }),
      ),
    );
    expect(erro).toEqual({
      codigo: 'not_found',
      mensagem: 'Município ou recorte não encontrado na base de Distorção Idade-Série.',
    });
  });
});

describe('DistorcaoIdadeSerieFacade (BE17 — série temporal, FE19/FE20)', () => {
  const ROOT = 'http://api.teste';
  let facade: DistorcaoIdadeSerieFacade;
  let http: HttpTestingController;

  const taxa = (indicador: string, valor: number | null, estado = 'disponivel') => ({
    indicador,
    taxa_percentual: valor,
    estado,
    valor_original: valor === null ? (estado === 'nao_informado' ? '--' : null) : String(valor),
    proveniencia: null,
  });

  const resposta = (
    serie: string,
    etapa: 'fundamental' | 'medio',
    pontos: [number, ReturnType<typeof taxa>][],
    variacao: number | null,
    dataCarga = '2026-11-30',
  ) => ({
    descricao: 'serie_temporal_distorcao_idade_serie_municipio',
    data: {
      municipio: { co_municipio: ABAETETUBA, no_municipio: 'Abaetetuba' },
      filtros: {
        ano_inicio: pontos[0][0],
        ano_fim: pontos[pontos.length - 1][0],
        dependencia: 'Total',
        localizacao: 'Total',
        etapa,
        serie,
      },
      serie: pontos.map(([ano, t]) => ({ ano, taxa: t })),
      variacao: {
        ano_inicio: pontos[0][0],
        ano_fim: pontos[pontos.length - 1][0],
        estado: variacao === null ? 'indisponivel' : 'disponivel',
        pontos_percentuais: variacao,
      },
      fonte: {
        nome: 'INEP',
        url: 'https://www.gov.br/inep',
        anos_referencia: [2022, 2023, 2024, 2025],
        data_carga: dataCarga,
      },
      metodologia: {
        versao: 'distorcao-idade-serie-v1-provisoria',
        homologada: false,
        definicao: 'Definição.',
        precisao_casas_decimais: 1,
        avisos: [],
      },
    },
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DISTORCAO_DADOS_FICTICIOS, useValue: false },
      ],
    });
    TestBed.inject(ApiConfiguration).rootUrl = ROOT;
    facade = TestBed.inject(DistorcaoIdadeSerieFacade);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const URL_SERIE = `${ROOT}/distorcao-idade-serie/municipios/${ABAETETUBA}/serie-temporal`;

  it('faz uma consulta por indicador, com etapa e série, e junta as séries', async () => {
    const resultado = firstValueFrom(
      facade.obterSerieTemporal(
        ABAETETUBA,
        recorte({ indicadores: ['fundamental_total', 'medio_total'] }),
      ),
    );
    const reqs = http.match((r) => r.url === URL_SERIE);
    expect(reqs).toHaveLength(2);
    const [fund, medio] = reqs;
    expect(fund.request.params.get('etapa')).toBe('fundamental');
    expect(fund.request.params.get('serie')).toBe('fundamental_total');
    expect(fund.request.params.get('ano_inicio')).toBe('2022');
    expect(fund.request.params.get('ano_fim')).toBe('2025');
    expect(fund.request.params.get('dependencia')).toBe('Total');
    expect(medio.request.params.get('etapa')).toBe('medio');
    expect(medio.request.params.get('serie')).toBe('medio_total');

    fund.flush(
      resposta(
        'fundamental_total',
        'fundamental',
        [
          [2022, taxa('fundamental_total', 19.5)],
          [2023, taxa('fundamental_total', 19.5)],
          [2024, taxa('fundamental_total', 18.9)],
          [2025, taxa('fundamental_total', 17)],
        ],
        -2.5,
      ),
    );
    medio.flush(
      resposta(
        'medio_total',
        'medio',
        [
          [2022, taxa('medio_total', 0)],
          [2023, taxa('medio_total', null, 'nao_informado')],
          [2024, taxa('medio_total', null, 'sem_registro')],
          [2025, taxa('medio_total', null, 'sem_registro')],
        ],
        null,
      ),
    );

    const serie = await resultado;
    expect(serie.ficticio).toBe(false);
    expect(serie.municipio.nome).toBe('Abaetetuba');
    expect(serie.series.map((s) => s.indicador.chave)).toEqual([
      'fundamental_total',
      'medio_total',
    ]);
    const [f, m] = serie.series;
    expect(f.pontos.map((p) => p.valor)).toEqual([19.5, 19.5, 18.9, 17]);
    expect(f.variacao.pontosPercentuais).toBe(-2.5);
    expect(m.pontos.map((p) => p.estado)).toEqual([
      'disponivel',
      'nao_informado',
      'sem_registro',
      'sem_registro',
    ]);
    expect(m.pontos[0].valor).toBe(0);
    expect(m.variacao.pontosPercentuais).toBeNull();
    expect(serie.fonte).toMatchObject({ url: 'https://www.gov.br/inep', dataCarga: '2026-11-30' });
  });

  it('comparação: uma consulta da BE17 por item', async () => {
    const resultado = firstValueFrom(
      facade.obterComparacao({
        modo: 'dependencias',
        anoInicio: 2023,
        anoFim: 2024,
        indicador: 'fundamental_total',
        itens: [
          {
            id: 'a',
            coMunicipio: ABAETETUBA,
            dependencia: 'Total',
            localizacao: 'Total',
            rotulo: 'A',
          },
          {
            id: 'b',
            coMunicipio: ABAETETUBA,
            dependencia: 'Municipal',
            localizacao: 'Rural',
            rotulo: 'B',
          },
        ],
      } as ConsultaComparacaoDistorcao),
    );
    const reqs = http.match((r) => r.url === URL_SERIE);
    expect(reqs).toHaveLength(2);
    expect(reqs[1].request.params.get('dependencia')).toBe('Municipal');
    expect(reqs[1].request.params.get('localizacao')).toBe('Rural');
    for (const req of reqs) {
      req.flush(
        resposta(
          'fundamental_total',
          'fundamental',
          [
            [2023, taxa('fundamental_total', 19.5)],
            [2024, taxa('fundamental_total', 18.9)],
          ],
          -0.6,
        ),
      );
    }
    const comparacao = await resultado;
    expect(comparacao.series).toHaveLength(2);
    expect(comparacao.series[0].variacao.pontosPercentuais).toBe(-0.6);
    expect(comparacao.ficticio).toBe(false);
  });

  it('indicador fora do catálogo ou lista vazia falha sem chamar a API', async () => {
    for (const indicadores of [[], ['fundamental_total', 'nao_existe']]) {
      const erro = await erroDe(
        firstValueFrom(
          facade.obterSerieTemporal(
            ABAETETUBA,
            recorte({ indicadores: indicadores as RecorteDistorcaoModel['indicadores'] }),
          ),
        ),
      );
      expect(erro.codigo).toBe('validation_error');
    }
    http.expectNone((r) => r.url === URL_SERIE);
  });

  it('cancelar a análise cancela todas as consultas da BE17', () => {
    const inscricao = facade.obterSerieTemporal(ABAETETUBA, recorte()).subscribe();
    const reqs = http.match((r) => r.url === URL_SERIE);
    expect(reqs).toHaveLength(4);
    inscricao.unsubscribe();
    expect(reqs.every((r) => r.cancelled)).toBe(true);
  });

  it('erro 422 da BE17 vira validation_error com a mensagem do recorte', async () => {
    const promessa = firstValueFrom(
      facade.obterSerieTemporal(ABAETETUBA, recorte({ indicadores: ['fundamental_total'] })),
    );
    http
      .expectOne((r) => r.url === URL_SERIE)
      .flush({ erro: 'validation_error' }, { status: 422, statusText: 'Unprocessable' });
    const erro = await erroDe(promessa);
    expect(erro.codigo).toBe('validation_error');
  });

  it('erro 503 da BE17 é repassado como falha da fonte', async () => {
    const promessa = firstValueFrom(
      facade.obterSerieTemporal(ABAETETUBA, recorte({ indicadores: ['fundamental_total'] })),
    );
    http
      .expectOne((r) => r.url === URL_SERIE)
      .flush(null, { status: 503, statusText: 'Service Unavailable' });
    const erro = await erroDe(promessa);
    expect(erro.codigo).not.toBe('validation_error');
  });
});
