import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  ConsultaComparacaoDistorcao,
  INDICADORES_DISTORCAO_PADRAO,
  RecorteDistorcaoModel,
} from '../models/distorcao-idade-serie.models';
import { ErroComparacaoMunicipioModel } from '../models/infraestrutura.models';
import {
  DistorcaoIdadeSerieFacade,
  LATENCIA_DADOS_FICTICIOS_MS,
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

describe('DistorcaoIdadeSerieFacade (dados fictícios no formato da proposta)', () => {
  let facade: DistorcaoIdadeSerieFacade;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: LATENCIA_DADOS_FICTICIOS_MS, useValue: 0 }],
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
      modo: 'municipios',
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
          modo: 'municipios',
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
