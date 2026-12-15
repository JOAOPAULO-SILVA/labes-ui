import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { gerarConsultaAnualFicticia } from '../mocks/gastos-educacao.mock';
import { ConsultaAnualGastosResponse } from '../../../core/api/models/consulta-anual-gastos-response';
import {
  mapConsultaAnualGastos,
  mapErroGastos,
  mapExerciciosGastos,
} from './gastos-educacao.mapper';

/** Exemplo sintético do contrato da BE19 (#99). */
const EXEMPLO_CONTRATO: ConsultaAnualGastosResponse = {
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
