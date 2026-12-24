import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';

import { ApiConfiguration } from '../../../core/api/api-configuration';
import amostraMunicipio from '../mocks/amostra-be24-conectividade-municipio.json';
import { CHAVES_METRICAS_CONECTIVIDADE } from '../models/conectividade-temporal.models';
import { EscolaBuscaModel } from '../models/infraestrutura.models';
import { ConectividadeFacade } from './conectividade.facade';
import {
  CONECTIVIDADE_TEMPORAL_FICTICIA,
  ConectividadeTemporalFacade,
  parametrosConectividade,
} from './conectividade-temporal.facade';
import { LATENCIA_DADOS_FICTICIOS_MS } from './distorcao-idade-serie.facade';
import { InfraestruturaFacade } from './infraestrutura.facade';

const ROOT = 'http://api.teste';
const ESCOLA: EscolaBuscaModel = {
  co_entidade: 15012345,
  nome: 'EMEF Exemplo',
  municipio: 'Belém',
  codigoMunicipio: 1501402,
  dependencia: 'Municipal',
  localizacao: null,
};
const RECORTE = {
  rede_ensino: ['Municipal' as const],
  pibid: true,
  ano_inicio: 2023,
  ano_fim: 2025,
  indicadores: ['in_internet', 'tp_rede_local', 'qt_desktop_aluno'],
};

describe('parametrosConectividade', () => {
  it('manda rede, PIBID e métricas só quando restringem a consulta', () => {
    expect(parametrosConectividade(RECORTE)).toEqual({
      rede_ensino: ['Municipal'],
      pibid: true,
      ano_inicio: 2023,
      ano_fim: 2025,
      indicadores: RECORTE.indicadores,
    });
    expect(
      parametrosConectividade({
        rede_ensino: [],
        pibid: null,
        ano_inicio: 2022,
        ano_fim: 2025,
        indicadores: [...CHAVES_METRICAS_CONECTIVIDADE],
      }),
    ).toEqual({ ano_inicio: 2022, ano_fim: 2025 });
    expect(parametrosConectividade({ ...RECORTE, pibid: false }).pibid).toBe(false);
  });
});

describe('ConectividadeTemporalFacade', () => {
  let http: HttpTestingController;

  const montar = (ficticia: boolean) => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ApiConfiguration, useValue: { rootUrl: ROOT } },
        { provide: CONECTIVIDADE_TEMPORAL_FICTICIA, useValue: ficticia },
        { provide: LATENCIA_DADOS_FICTICIOS_MS, useValue: 0 },
        { provide: InfraestruturaFacade, useValue: { listarEscolasParaBusca: () => of([ESCOLA]) } },
        {
          provide: ConectividadeFacade,
          useValue: { listarFiltros: () => of({ anos: [], metricas: [], municipios: [] }) },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    return TestBed.inject(ConectividadeTemporalFacade);
  };

  afterEach(() => http.verify());

  it('sem anos no /filtros, usa o período padrão', async () => {
    const facade = montar(false);
    expect((await firstValueFrom(facade.listarFiltros())).anos).toEqual([2022, 2023, 2024, 2025]);
  });

  it('com a flag desligada, consome a visão Município da BE24', async () => {
    const facade = montar(false);
    const resposta = firstValueFrom(
      facade.obterMunicipio({ codigo: 1502103, nome: 'Cametá' }, RECORTE),
    );
    const req = http.expectOne(
      (r) => r.url === `${ROOT}/conectividade/analise-temporal/municipios/1502103`,
    );
    expect(req.request.params.getAll('rede_ensino')).toEqual(['Municipal']);
    expect(req.request.params.get('pibid')).toBe('true');
    expect(req.request.params.getAll('indicadores')).toEqual(RECORTE.indicadores);
    req.flush(amostraMunicipio);
    expect((await resposta).serie.at(-1)?.metricas['in_internet'].percentual).toBe(70.59);
  });

  it('com a flag desligada, consome a comparação da escola e traduz os erros', async () => {
    const facade = montar(false);
    const falha = firstValueFrom(facade.obterComparacaoEscola(15068293, RECORTE));
    http
      .expectOne(
        (r) =>
          r.url === `${ROOT}/conectividade/analise-temporal/escolas/15068293/comparacao-municipio`,
      )
      .flush({ code: 'internal_error', message: 'x' }, { status: 500, statusText: 'Erro' });
    await expect(falha).rejects.toMatchObject({ codigo: 'internal_error' });
  });

  it('com a flag ligada, simula as duas rotas sem chamar a API', async () => {
    const facade = montar(true);
    expect(facade.ficticia).toBe(true);
    const visao = await firstValueFrom(
      facade.obterMunicipio({ codigo: 1501402, nome: 'Belém' }, RECORTE),
    );
    expect(visao.metodologia.versao).toContain('ficticia');
    const comparacao = await firstValueFrom(
      facade.obterComparacaoEscola(ESCOLA.co_entidade, RECORTE),
    );
    expect(comparacao.escola.nome).toBe('EMEF Exemplo');
    await expect(firstValueFrom(facade.obterComparacaoEscola(1, RECORTE))).rejects.toMatchObject({
      codigo: 'not_found',
      mensagem: 'Escola não encontrada na fonte consultada.',
    });
    http.expectNone(() => true);
  });
});
