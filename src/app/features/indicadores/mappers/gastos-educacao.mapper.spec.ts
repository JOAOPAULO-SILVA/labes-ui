import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import {
  gerarConsultaAnualFicticia,
  gerarExerciciosFicticios,
  gerarSerieGastosFicticia,
} from '../mocks/gastos-educacao.mock';
import {
  ConsultaAnualGastosResponseDto,
  SerieGastosEducacaoResponseDto,
} from '../models/gastos-educacao.contrato';
import { CONTAS_EDUCACAO } from '../models/gastos-educacao.models';
import {
  mapConsultaAnualGastos,
  mapErroGastos,
  mapExerciciosGastos,
  mapSerieGastos,
} from './gastos-educacao.mapper';

/** Exemplo sintético do contrato da BE19 (#99). */
const EXEMPLO_CONTRATO: ConsultaAnualGastosResponseDto = {
  descricao: 'consulta_anual_gastos_educacao',
  data: {
    municipio: { co_municipio: 1500107, no_municipio: 'Abaetetuba' },
    filtros: { ano: 2024 },
    fonte: { nome: 'DCA/Siconfi', anexo: 'I-E', data_carga: '2026-12-07' },
    estagio: 'liquidada',
    recorte_contabil: 'recorte_sintetico',
    unidade: 'BRL',
    total_educacao: { conta: '12', valor: '1000.00', estado: 'disponivel' },
    subfuncoes: [
      { conta: '12.361', valor: '400.00', estado: 'disponivel', participacao_percentual: 40 },
      { conta: '12.362', valor: '0.00', estado: 'disponivel', participacao_percentual: 0 },
      { conta: '12.364', valor: null, estado: 'sem_informacao', participacao_percentual: null },
    ],
  },
};

describe('gastos-educacao.mapper (FE22)', () => {
  it('mapeia o exemplo do contrato: 400 de 1.000 é 40%, zero declarado é 0 e ausência é null', () => {
    const m = mapConsultaAnualGastos(EXEMPLO_CONTRATO, false);
    expect(m.municipio).toEqual({ codigo: 1500107, nome: 'Abaetetuba' });
    expect(m.ano).toBe(2024);
    expect(m.total).toEqual({
      conta: '12',
      classificacao: 'Educação (total da função)',
      valor: 1000,
    });
    expect(m.subfuncoes).toEqual([
      { conta: '12.361', classificacao: 'Ensino Fundamental', valor: 400, participacao: 40 },
      { conta: '12.362', classificacao: 'Ensino Médio', valor: 0, participacao: 0 },
      { conta: '12.364', classificacao: 'Ensino Superior', valor: null, participacao: null },
    ]);
    expect(m.fonte).toEqual({ nome: 'DCA/Siconfi', anexo: 'I-E', dataCarga: '2026-12-07' });
    expect(m.estagio).toBe('liquidada');
    expect(m.ficticio).toBe(false);
  });

  it('não inventa participação para subfunção sem valor', () => {
    const dto = structuredClone(EXEMPLO_CONTRATO);
    dto.data.subfuncoes[2] = {
      conta: '12.364',
      valor: null,
      estado: 'sem_informacao',
      participacao_percentual: 5,
    };
    expect(mapConsultaAnualGastos(dto, false).subfuncoes[2].participacao).toBeNull();
  });

  it('ordena e remove exercícios repetidos', () => {
    const m = mapExerciciosGastos(
      { descricao: 'filtros_gastos_educacao', data: { anos: [2024, 2022, 2024, 2023] } },
      true,
    );
    expect(m).toEqual({ anos: [2022, 2023, 2024], ficticio: true });
  });

  it('usa os códigos e textos das consultas municipais', () => {
    expect(mapErroGastos(new HttpErrorResponse({ status: 404 })).mensagem).toBe(
      'Município não encontrado na fonte consultada.',
    );
    expect(
      mapErroGastos(
        new HttpErrorResponse({ status: 503, error: { code: 'warehouse_unavailable' } }),
      ).codigo,
    ).toBe('warehouse_unavailable');
  });
});

describe('gastos-educacao.mock (FE22)', () => {
  const consulta = (co: number, ano: number) =>
    mapConsultaAnualGastos(gerarConsultaAnualFicticia({ co_municipio: co, ano }), true);

  it('Mocajuba 2024 reproduz a amostra oficial conciliada no contrato, até os centavos', () => {
    const m = consulta(1504604, 2024);
    expect(m.total.valor).toBe(81_320_923.06);
    expect(m.subfuncoes.map((s) => [s.valor, s.participacao])).toEqual([
      [68_799_916.83, 84.6],
      [1_311_732.56, 1.61],
      [82_715.35, 0.1],
    ]);
  });

  it('Belém 2024 não tem Ensino Superior e mantém as demais contas', () => {
    const m = consulta(1501402, 2024);
    expect(m.total.valor).toBe(862_847_902.51);
    expect(m.subfuncoes.map((s) => s.participacao)).toEqual([58.73, 0.23, null]);
  });

  it('Acará 2022 tem total ausente: nenhuma participação é calculada', () => {
    const m = consulta(1500206, 2022);
    expect(m.total.valor).toBeNull();
    expect(m.subfuncoes[0].valor).not.toBeNull();
    expect(m.subfuncoes.every((s) => s.participacao === null)).toBe(true);
  });

  it('Abaetetuba 2023 tem Ensino Médio com zero declarado', () => {
    expect(consulta(1500107, 2023).subfuncoes[1]).toMatchObject({ valor: 0, participacao: 0 });
  });

  it('o mesmo recorte devolve sempre os mesmos valores', () => {
    expect(consulta(1502400, 2021)).toEqual(consulta(1502400, 2021));
  });

  it('simula 404 para município fora do SIE e 503 em Breves 2020', () => {
    expect(() => gerarConsultaAnualFicticia({ co_municipio: 3550308, ano: 2024 })).toThrow();
    try {
      gerarConsultaAnualFicticia({ co_municipio: 1501808, ano: 2020 });
    } catch (erro) {
      expect(mapErroGastos(erro).codigo).toBe('warehouse_unavailable');
    }
  });
});

const MOCAJUBA = 1504604;

const serieDto = (
  pontos: SerieGastosEducacaoResponseDto['data']['pontos'],
): SerieGastosEducacaoResponseDto => ({
  descricao: 'serie_temporal_gastos_educacao',
  data: {
    municipio: { co_municipio: MOCAJUBA, no_municipio: 'Mocajuba' },
    filtros: { conta: '12.362' },
    fonte: { nome: 'DCA/Siconfi', anexo: 'I-E', data_carga: '2026-12-07' },
    estagio: 'liquidada',
    recorte_contabil: 'recorte_sintetico',
    unidade: 'BRL',
    cobertura: { ano_inicio: 2022, ano_fim: 2024 },
    pontos,
  },
});

describe('mapSerieGastos (FE23)', () => {
  it('ordena os anos, mantém zero declarado como 0 e ausência como null', () => {
    const serie = mapSerieGastos(
      serieDto([
        { ano: 2024, valor: '1311732.56', estado: 'disponivel' },
        { ano: 2022, valor: '0.00', estado: 'disponivel' },
        { ano: 2023, valor: null, estado: 'sem_informacao' },
      ]),
      false,
    );
    expect(serie.classificacao).toBe('Ensino Médio');
    expect(serie.cobertura).toEqual({ anoInicio: 2022, anoFim: 2024 });
    expect(serie.pontos).toEqual([
      { ano: 2022, valor: 0 },
      { ano: 2023, valor: null },
      { ano: 2024, valor: 1311732.56 },
    ]);
  });

  it('não aceita valor marcado como sem informação nem ano repetido', () => {
    const serie = mapSerieGastos(
      serieDto([
        { ano: 2023, valor: '10.00', estado: 'sem_informacao' },
        { ano: 2023, valor: '99.00', estado: 'disponivel' },
        { ano: 2024, valor: 'abc', estado: 'disponivel' },
      ]),
      true,
    );
    expect(serie.pontos).toEqual([
      { ano: 2023, valor: null },
      { ano: 2024, valor: null },
    ]);
    expect(serie.ficticio).toBe(true);
  });
});

describe('gastos-educacao.mock, série temporal (FE23)', () => {
  it('Mocajuba 2023 e 2024 reproduzem a amostra da DAD13 até os centavos', () => {
    const total = gerarSerieGastosFicticia({ co_municipio: MOCAJUBA, conta: '12' }).data.pontos;
    const fundamental = gerarSerieGastosFicticia({ co_municipio: MOCAJUBA, conta: '12.361' }).data
      .pontos;
    expect(total.find((p) => p.ano === 2023)?.valor).toBe('80367001.92');
    expect(total.find((p) => p.ano === 2024)?.valor).toBe('81320923.06');
    expect(fundamental.find((p) => p.ano === 2023)?.valor).toBe('70490549.16');
  });

  it('coincide com a consulta anual em todos os exercícios e classificações', () => {
    for (const co of [MOCAJUBA, 1500107, 1500602, 1501402]) {
      const anos = gerarExerciciosFicticios(co).data.anos;
      for (const conta of CONTAS_EDUCACAO) {
        const serie = gerarSerieGastosFicticia({ co_municipio: co, conta }).data;
        expect(serie.pontos.map((p) => p.ano)).toEqual(anos);
        for (const ponto of serie.pontos) {
          const anual = gerarConsultaAnualFicticia({ co_municipio: co, ano: ponto.ano }).data;
          const valor =
            conta === '12'
              ? anual.total_educacao.valor
              : anual.subfuncoes.find((s) => s.conta === conta)?.valor;
          expect(ponto.valor).toBe(valor);
        }
      }
    }
  });

  it('cobre lacuna, exercício único, município sem exercícios e falha', () => {
    const altamira = gerarSerieGastosFicticia({ co_municipio: 1500602, conta: '12' }).data;
    expect(altamira.pontos.find((p) => p.ano === 2021)).toEqual({
      ano: 2021,
      valor: null,
      estado: 'sem_informacao',
    });
    expect(
      gerarSerieGastosFicticia({ co_municipio: 1503101, conta: '12' }).data.pontos,
    ).toHaveLength(1);
    const portoDeMoz = gerarSerieGastosFicticia({ co_municipio: 1505908, conta: '12' }).data;
    expect(portoDeMoz.pontos).toEqual([]);
    expect(portoDeMoz.cobertura).toBeNull();
    expect(() => gerarSerieGastosFicticia({ co_municipio: 1501808, conta: '12' })).toThrow(
      HttpErrorResponse,
    );
  });
});
