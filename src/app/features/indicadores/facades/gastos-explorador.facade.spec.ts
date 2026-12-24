import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';

import { ApiConfiguration } from '../../../core/api/api-configuration';
import { gerarComparacaoMunicipiosFicticia } from '../mocks/gastos-explorador.mock';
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

  const respostaApi = (exercicio: number) =>
    gerarComparacaoMunicipiosFicticia({
      co_municipio_a: MOCAJUBA,
      co_municipio_b: CAMETA,
      exercicio,
      estagio: 'liquidada',
    });

  it('lista os municípios das demais visões de gastos', async () => {
    const { facade } = configurar(true);
    expect(await firstValueFrom(facade.listarMunicipios())).toEqual([
      { codigo: MOCAJUBA, nome: 'Mocajuba' },
    ]);
  });

  describe('com dados simulados no formato da BE22', () => {
    it('avisa da prévia e monta a tabela e a série', async () => {
      const { facade } = configurar(true);
      expect(facade.usaDadosFicticios).toBe(true);

      const tabela = await firstValueFrom(facade.obterExplorador(CONSULTA));
      expect(tabela.ficticio).toBe(true);
      expect(tabela.linhas.map((l) => l.conta)).toEqual([
        '12',
        '12.361',
        '12.362',
        '12.364',
        '12.365',
        '12.366',
        '12.367',
      ]);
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
      // A série de Breves inclui 2022: falha inteira, sem pontos parciais.
      const serie = await erroDe(
        firstValueFrom(facade.obterSerie({ ...SERIE, comparado: BREVES })),
      );
      expect(serie.codigo).toBe('warehouse_unavailable');
      const repetido = await erroDe(
        firstValueFrom(facade.obterExplorador({ ...CONSULTA, comparado: MOCAJUBA })),
      );
      expect(repetido.codigo).toBe('validation_error');
    });
  });

  describe('com a API (BE22)', () => {
    it('consulta a comparação do exercício, sempre com despesas liquidadas', async () => {
      const { facade, http } = configurar(false);
      expect(facade.usaDadosFicticios).toBe(false);
      const promessa = firstValueFrom(facade.obterExplorador(CONSULTA));
      const req = http.expectOne((r) => r.url === `${RAIZ}/gastos-educacao/comparacao-municipios`);
      expect(req.request.method).toBe('GET');
      expect(req.request.params.get('co_municipio_a')).toBe(String(MOCAJUBA));
      expect(req.request.params.get('co_municipio_b')).toBe(String(CAMETA));
      expect(req.request.params.get('exercicio')).toBe('2024');
      expect(req.request.params.get('estagio')).toBe('liquidada');
      req.flush(respostaApi(2024));
      const tabela = await promessa;
      expect(tabela.ficticio).toBe(false);
      expect(tabela.linhas[1].principal.valor).toBe(68799916.83);
    });

    it('monta a série com um pedido por exercício e reaproveita as respostas', async () => {
      const { facade, http } = configurar(false);
      const promessa = firstValueFrom(facade.obterSerie(SERIE));
      const pedidos = http.match((r) => r.url === `${RAIZ}/gastos-educacao/comparacao-municipios`);
      expect(pedidos.map((r) => r.request.params.get('exercicio'))).toEqual([
        '2022',
        '2023',
        '2024',
        '2025',
      ]);
      for (const req of pedidos)
        req.flush(respostaApi(Number(req.request.params.get('exercicio'))));
      expect((await promessa).pontos).toHaveLength(4);

      // Outra linha e outra medida: mesmas respostas, nenhum pedido novo.
      const outra = await firstValueFrom(
        facade.obterSerie({ ...SERIE, conta: '12.365', medida: 'valor' }),
      );
      expect(outra.classificacao).toBe('Educação Infantil');
      const tabela = await firstValueFrom(facade.obterExplorador(CONSULTA));
      expect(tabela.ano).toBe(2024);
      http.expectNone(() => true);
    });

    it('converte o erro HTTP e não guarda a falha', async () => {
      const { facade, http } = configurar(false);
      const promessa = erroDe(firstValueFrom(facade.obterExplorador(CONSULTA)));
      http
        .expectOne(() => true)
        .flush(
          { code: 'warehouse_unavailable', message: 'x' },
          { status: 503, statusText: 'Service Unavailable' },
        );
      expect((await promessa).codigo).toBe('warehouse_unavailable');

      // Tentar de novo consulta outra vez.
      const nova = firstValueFrom(facade.obterExplorador(CONSULTA));
      http.expectOne(() => true).flush(respostaApi(2024));
      expect((await nova).linhas).toHaveLength(7);
    });

    it('404 vira município não encontrado', async () => {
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
