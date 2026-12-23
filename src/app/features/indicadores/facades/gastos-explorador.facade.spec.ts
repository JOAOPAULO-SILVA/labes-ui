import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';

import { ApiConfiguration } from '../../../core/api/api-configuration';
import {
  gerarExploradorFicticio,
  gerarSerieExploradorFicticia,
} from '../mocks/gastos-explorador.mock';
import { ErroComparacaoMunicipioModel } from '../models/infraestrutura.models';
import { LATENCIA_DADOS_FICTICIOS_MS } from './distorcao-idade-serie.facade';
import { GastosEducacaoFacade } from './gastos-educacao.facade';
import {
  GASTOS_EXPLORADOR_DADOS_FICTICIOS,
  GastosExploradorFacade,
} from './gastos-explorador.facade';

const MOCAJUBA = 1504604;
const CAMETA = 1502103;
const BREVES = 1501808;
const RAIZ = 'https://api.teste';

async function erroDe(promessa: Promise<unknown>): Promise<ErroComparacaoMunicipioModel> {
  try {
    await promessa;
  } catch (erro) {
    return erro as ErroComparacaoMunicipioModel;
  }
  throw new Error('A consulta deveria ter falhado.');
}

function configurar(ficticio: boolean) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: ApiConfiguration, useValue: { rootUrl: RAIZ } },
      { provide: LATENCIA_DADOS_FICTICIOS_MS, useValue: 0 },
      { provide: GASTOS_EXPLORADOR_DADOS_FICTICIOS, useValue: ficticio },
      {
        provide: GastosEducacaoFacade,
        useValue: { listarMunicipios: () => of([{ codigo: MOCAJUBA, nome: 'Mocajuba' }]) },
      },
    ],
  });
  return {
    facade: TestBed.inject(GastosExploradorFacade),
    http: TestBed.inject(HttpTestingController),
  };
}

const CONSULTA = { principal: MOCAJUBA, comparado: CAMETA, ano: 2024, medida: 'valor' as const };
const SERIE = {
  principal: MOCAJUBA,
  comparado: CAMETA,
  conta: '12.361',
  medida: 'participacao' as const,
};

describe('GastosExploradorFacade', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('lista os municípios das demais visões de gastos', async () => {
    const { facade } = configurar(true);
    expect(await firstValueFrom(facade.listarMunicipios())).toEqual([
      { codigo: MOCAJUBA, nome: 'Mocajuba' },
    ]);
  });

  describe('com dados simulados (BE22 ainda não publicada)', () => {
    it('avisa da prévia e monta a tabela e a série no formato proposto', async () => {
      const { facade } = configurar(true);
      expect(facade.usaDadosFicticios).toBe(true);

      const tabela = await firstValueFrom(facade.obterExplorador(CONSULTA));
      expect(tabela.ficticio).toBe(true);
      expect(tabela.linhas.map((l) => l.conta)).toEqual(['12', '12.361', '12.362', '12.364']);
      expect(tabela.regiao.pares.map((p) => p.nome)).toEqual([
        'Cametá',
        'Limoeiro do Ajuru',
        'Oeiras do Pará',
      ]);

      const serie = await firstValueFrom(facade.obterSerie(SERIE));
      expect(serie.pontos.map((p) => p.ano)).toEqual([2022, 2023, 2024, 2025]);
      expect(serie.pontos[2].regional.valor).toBe(75.99);
    });

    it('converte as falhas simuladas nos erros da tela', async () => {
      const { facade } = configurar(true);
      const erro = await erroDe(
        firstValueFrom(facade.obterExplorador({ ...CONSULTA, principal: BREVES, ano: 2022 })),
      );
      expect(erro.codigo).toBe('warehouse_unavailable');
      const repetido = await erroDe(
        firstValueFrom(facade.obterExplorador({ ...CONSULTA, comparado: MOCAJUBA })),
      );
      expect(repetido.codigo).toBe('validation_error');
    });
  });

  describe('com a API', () => {
    it('consulta a rota proposta da tabela', async () => {
      const { facade, http } = configurar(false);
      expect(facade.usaDadosFicticios).toBe(false);
      const promessa = firstValueFrom(facade.obterExplorador(CONSULTA));
      const req = http.expectOne(
        (r) => r.url === `${RAIZ}/gastos-educacao/municipios/${MOCAJUBA}/comparativo`,
      );
      expect(req.request.method).toBe('GET');
      expect(req.request.params.get('co_municipio_comparado')).toBe(String(CAMETA));
      expect(req.request.params.get('ano')).toBe('2024');
      expect(req.request.params.get('medida')).toBe('valor');
      req.flush(
        gerarExploradorFicticio({
          co_municipio: MOCAJUBA,
          co_municipio_comparado: CAMETA,
          ano: 2024,
          medida: 'valor',
        }),
      );
      const tabela = await promessa;
      expect(tabela.ficticio).toBe(false);
      expect(tabela.linhas[1].principal.valor).toBe(68799916.83);
    });

    it('consulta a série de 2022 a 2025 da conta escolhida', async () => {
      const { facade, http } = configurar(false);
      const promessa = firstValueFrom(facade.obterSerie(SERIE));
      const req = http.expectOne(
        (r) =>
          r.url === `${RAIZ}/gastos-educacao/municipios/${MOCAJUBA}/comparativo/serie-temporal`,
      );
      expect(req.request.params.get('conta')).toBe('12.361');
      expect(req.request.params.get('medida')).toBe('participacao');
      expect(req.request.params.get('ano_inicio')).toBe('2022');
      expect(req.request.params.get('ano_fim')).toBe('2025');
      req.flush(
        gerarSerieExploradorFicticia({
          co_municipio: MOCAJUBA,
          co_municipio_comparado: CAMETA,
          conta: '12.361',
          medida: 'participacao',
          ano_inicio: 2022,
          ano_fim: 2025,
        }),
      );
      expect((await promessa).pontos).toHaveLength(4);
    });

    it('converte o erro HTTP', async () => {
      const { facade, http } = configurar(false);
      const promessa = erroDe(firstValueFrom(facade.obterExplorador(CONSULTA)));
      http
        .expectOne(() => true)
        .flush(
          { code: 'not_found', message: 'Município fora do recorte do SIE.' },
          { status: 404, statusText: 'Not Found' },
        );
      expect((await promessa).codigo).toBe('not_found');
    });
  });
});
