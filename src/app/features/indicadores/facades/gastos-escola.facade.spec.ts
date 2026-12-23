import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiConfiguration } from '../../../core/api/api-configuration';
import amostras from '../mocks/gastos-escola-be21.json';
import { ParametrosGastosEscolaModel } from '../models/gastos-escola.models';
import { EscolaBuscaModel, ErroComparacaoMunicipioModel } from '../models/infraestrutura.models';
import { LATENCIA_DADOS_FICTICIOS_MS } from './distorcao-idade-serie.facade';
import { GastosEducacaoFacade } from './gastos-educacao.facade';
import { GASTOS_ESCOLA_DADOS_FICTICIOS, GastosEscolaFacade } from './gastos-escola.facade';
import { InfraestruturaFacade } from './infraestrutura.facade';

const MOCAJUBA = 1504604;
const BELEM = 1501402;
const RAIZ = 'https://api.teste';

const escola = (
  co_entidade: number,
  nome: string,
  codigoMunicipio: number | null,
  dependencia = 'Municipal',
): EscolaBuscaModel => ({
  co_entidade,
  nome,
  municipio: null,
  codigoMunicipio,
  dependencia,
  localizacao: 'Urbana',
});

/** Catálogo do mapa, usado só nos dados fictícios. */
const CATALOGO: EscolaBuscaModel[] = [
  escola(15000002, 'Escola Vila Nova', MOCAJUBA),
  escola(15000001, 'Escola Água Clara', MOCAJUBA),
  escola(15000008, 'Escola Estadual do Centro', MOCAJUBA, 'Estadual'),
  escola(15000009, 'Escola sem município', null),
  escola(15000010, 'Escola de Belém', BELEM),
];

const FILTROS: ParametrosGastosEscolaModel = {
  coEntidade: 15076865,
  anoInicio: 2022,
  anoFim: 2025,
  conta: '12.361',
  indicador: 'infraestrutura',
};

async function erroDe(promessa: Promise<unknown>): Promise<ErroComparacaoMunicipioModel> {
  try {
    await promessa;
  } catch (erro) {
    return erro as ErroComparacaoMunicipioModel;
  }
  throw new Error('A consulta deveria ter falhado.');
}

function configurar(ficticio: boolean) {
  const listarEscolasParaBusca = vi.fn(() => of(CATALOGO));
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: ApiConfiguration, useValue: { rootUrl: RAIZ } },
      { provide: LATENCIA_DADOS_FICTICIOS_MS, useValue: 0 },
      { provide: GASTOS_ESCOLA_DADOS_FICTICIOS, useValue: ficticio },
      { provide: InfraestruturaFacade, useValue: { listarEscolasParaBusca } },
      {
        provide: GastosEducacaoFacade,
        useValue: { listarMunicipios: () => of([{ codigo: MOCAJUBA, nome: 'Mocajuba' }]) },
      },
    ],
  });
  return {
    facade: TestBed.inject(GastosEscolaFacade),
    http: TestBed.inject(HttpTestingController),
    listarEscolasParaBusca,
  };
}

describe('GastosEscolaFacade (FE24)', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('repassa os municípios da consulta anual', async () => {
    const { facade } = configurar(false);
    expect(await firstValueFrom(facade.listarMunicipios())).toEqual([
      { codigo: MOCAJUBA, nome: 'Mocajuba' },
    ]);
  });

  describe('com a API (BE21)', () => {
    it('lista as escolas elegíveis do município no período', async () => {
      const { facade, http, listarEscolasParaBusca } = configurar(false);
      expect(facade.usaDadosFicticios).toBe(false);
      const resposta = firstValueFrom(facade.listarEscolas(MOCAJUBA, 2022, 2025));
      const req = http.expectOne(
        (r) => r.url === `${RAIZ}/gastos-educacao/municipios/1504604/escolas`,
      );
      expect(req.request.method).toBe('GET');
      expect(req.request.params.get('ano_inicio')).toBe('2022');
      expect(req.request.params.get('ano_fim')).toBe('2025');
      req.flush(amostras.escolasMocajuba);

      const escolas = await resposta;
      expect(escolas.map((e) => e.nome)).toEqual([
        'E M E F CAMPO ALEGRE',
        'E M E F PADRE PEDRO HERMANS',
        'E M E I F BELA VISTA',
      ]);
      expect(escolas[0]).toMatchObject({
        codigoMunicipio: MOCAJUBA,
        anosElegiveis: [2022, 2023, 2025],
      });
      // Com a API, o catálogo do mapa não é usado.
      expect(listarEscolasParaBusca).not.toHaveBeenCalled();
    });

    it('município fora do SIE na lista de escolas vira erro do município', async () => {
      const { facade, http } = configurar(false);
      const resposta = erroDe(firstValueFrom(facade.listarEscolas(3550308, 2022, 2025)));
      http
        .expectOne(() => true)
        .flush(amostras.erroMunicipioForaDoSie.corpo, { status: 404, statusText: 'Not Found' });
      const erro = await resposta;
      expect(erro.codigo).toBe('not_found');
      expect(erro.mensagem).not.toContain('vínculo elegível');
    });

    it('chama a comparação da BE21 com os filtros e mapeia a resposta', async () => {
      const { facade, http } = configurar(false);
      const resposta = firstValueFrom(facade.obterComparacao(FILTROS));
      const req = http.expectOne(
        (r) => r.url === `${RAIZ}/gastos-educacao/escolas/15076865/comparacao`,
      );
      expect(req.request.method).toBe('GET');
      expect(req.request.params.get('ano_inicio')).toBe('2022');
      expect(req.request.params.get('ano_fim')).toBe('2025');
      expect(req.request.params.get('conta')).toBe('12.361');
      expect(req.request.params.get('indicador')).toBe('infraestrutura');
      req.flush(amostras.completa);

      const comparacao = await resposta;
      expect(comparacao.ficticio).toBe(false);
      expect(comparacao.regiaoImediata).toBe('Cametá');
      expect(comparacao.pontos.map((p) => p.gastoMunicipal)).toEqual([
        53_872_412.19,
        70_490_549.16,
        68_799_916.83,
        null,
      ]);
    });

    it('404 da comparação vira a mensagem de escola sem vínculo elegível', async () => {
      const { facade, http } = configurar(false);
      const resposta = erroDe(firstValueFrom(facade.obterComparacao(FILTROS)));
      http
        .expectOne(() => true)
        .flush(amostras.erro404.corpo, { status: 404, statusText: 'Not Found' });
      const erro = await resposta;
      expect(erro.codigo).toBe('not_found');
      expect(erro.mensagem).toContain('não tem vínculo elegível');
    });

    it('503 vira erro recuperável do warehouse', async () => {
      const { facade, http } = configurar(false);
      const resposta = erroDe(firstValueFrom(facade.obterComparacao(FILTROS)));
      http
        .expectOne(() => true)
        .flush(
          { code: 'warehouse_unavailable', message: 'x' },
          { status: 503, statusText: 'Service Unavailable' },
        );
      expect((await resposta).codigo).toBe('warehouse_unavailable');
    });
  });

  describe('com dados fictícios', () => {
    it('lista as escolas municipais do catálogo, em ordem alfabética, lendo o catálogo uma vez', async () => {
      const { facade, listarEscolasParaBusca } = configurar(true);
      expect(facade.usaDadosFicticios).toBe(true);
      expect(await firstValueFrom(facade.listarEscolas(MOCAJUBA, 2022, 2025))).toEqual([
        {
          codigo: 15000001,
          nome: 'Escola Água Clara',
          codigoMunicipio: MOCAJUBA,
          anosElegiveis: [2022, 2023, 2024, 2025],
        },
        {
          codigo: 15000002,
          nome: 'Escola Vila Nova',
          codigoMunicipio: MOCAJUBA,
          anosElegiveis: [2022, 2023, 2024, 2025],
        },
      ]);
      expect(await firstValueFrom(facade.listarEscolas(BELEM, 2023, 2024))).toHaveLength(1);
      expect(listarEscolasParaBusca).toHaveBeenCalledTimes(1);
    });

    it('não chama a API e marca a comparação como fictícia', async () => {
      const { facade } = configurar(true);
      const comparacao = await firstValueFrom(
        facade.obterComparacao({ ...FILTROS, coEntidade: 15000001, anoInicio: 2024 }),
      );
      expect(comparacao.ficticio).toBe(true);
      expect(comparacao.escola).toEqual({ codigo: 15000001, nome: 'Escola Água Clara' });
      expect(comparacao.municipio.nome).toBe('Mocajuba');
      expect(comparacao.regiaoImediata).toBe('Cametá');
      expect(comparacao.pontos.map((p) => p.ano)).toEqual([2024, 2025]);
      // A rede do município tem só outra escola municipal (a estadual fica de fora).
      expect(comparacao.pontos[0].referenciaEscolas.paresElegiveis).toBe(1);
      expect(comparacao.pontos[0].coberturaIndicador?.total).toBe(17);
    });

    it('escola fora da rede municipal responde como a BE21: sem vínculo elegível', async () => {
      const { facade } = configurar(true);
      const erro = await erroDe(
        firstValueFrom(facade.obterComparacao({ ...FILTROS, coEntidade: 15000008 })),
      );
      expect(erro.codigo).toBe('not_found');
    });

    it('período inválido é erro de validação nas duas rotas', async () => {
      const { facade } = configurar(true);
      expect(
        (await erroDe(firstValueFrom(facade.listarEscolas(MOCAJUBA, 2025, 2025)))).codigo,
      ).toBe('validation_error');
      const erro = await erroDe(
        firstValueFrom(
          facade.obterComparacao({ ...FILTROS, coEntidade: 15000001, anoInicio: 2025 }),
        ),
      );
      expect(erro.codigo).toBe('validation_error');
    });
  });
});
