import { describe, expect, it } from 'vitest';

import { ConsultaAnualGastosModel } from '../../../models/gastos-educacao.models';
import {
  descreverFonteGastos,
  exibirParticipacao,
  formatarMoeda,
  montarCartoesGastos,
  montarLinhasGastos,
  semDados,
} from './consulta-anual-gastos';

const consulta = (
  total: number | null,
  subfuncoes: [number | null, number | null][],
): ConsultaAnualGastosModel => ({
  municipio: { codigo: 1500107, nome: 'Abaetetuba' },
  ano: 2024,
  fonte: { nome: 'DCA/Siconfi', anexo: 'I-E', dataCarga: '2026-12-07' },
  estagio: 'liquidada',
  recorteContabil: 'recorte_sintetico',
  unidade: 'BRL',
  total: { conta: '12', classificacao: 'Educação (total da função)', valor: total },
  subfuncoes: (['12.361', '12.362', '12.364'] as const).map((conta, i) => ({
    conta,
    classificacao: ['Ensino Fundamental', 'Ensino Médio', 'Ensino Superior'][i],
    valor: subfuncoes[i][0],
    participacao: subfuncoes[i][1],
  })),
  ficticio: false,
});

describe('consulta-anual-gastos (FE22)', () => {
  it('formata reais com centavos; zero declarado é R$ 0,00 e ausência é "Sem informação"', () => {
    expect(formatarMoeda(81_320_923.06)).toBe('R$ 81.320.923,06');
    expect(formatarMoeda(0)).toBe('R$ 0,00');
    expect(formatarMoeda(null)).toBe('Sem informação');
  });

  it('critério 2 e 3 da FE22: 40%, 0% e participação indisponível', () => {
    const linhas = montarLinhasGastos(
      consulta(1000, [
        [400, 40],
        [0, 0],
        [null, null],
      ]),
    );
    expect(linhas.map((l) => [l.valor, l.participacao.valor])).toEqual([
      ['R$ 400,00', '40,00%'],
      ['R$ 0,00', '0,00%'],
      ['Sem informação', 'Indisponível'],
    ]);
    expect(linhas[2].participacao.detalhe).toBe('Subfunção sem informação');
  });

  it('total ausente ou zero deixa a participação indisponível, mesmo com valor na subfunção', () => {
    const sub = consulta(null, [
      [400, null],
      [0, null],
      [null, null],
    ]).subfuncoes[0];
    expect(exibirParticipacao(sub, { conta: '12', classificacao: '', valor: null })).toEqual({
      valor: 'Indisponível',
      detalhe: 'Total da Educação sem informação',
    });
    expect(exibirParticipacao(sub, { conta: '12', classificacao: '', valor: 0 })).toEqual({
      valor: 'Indisponível',
      detalhe: 'Total da Educação igual a zero',
    });
  });

  it('identifica o recorte sem dados', () => {
    expect(
      semDados(
        consulta(null, [
          [null, null],
          [null, null],
          [null, null],
        ]),
      ),
    ).toBe(true);
    expect(
      semDados(
        consulta(null, [
          [0, null],
          [null, null],
          [null, null],
        ]),
      ),
    ).toBe(false);
  });

  it('fonte, estágio, exercício, unidade e data da carga ficam legíveis', () => {
    const c = consulta(1000, [
      [400, 40],
      [0, 0],
      [null, null],
    ]);
    expect(descreverFonteGastos(c)).toBe(
      'Fonte: DCA/Siconfi, Anexo I-E · Exercício 2024 · Despesas liquidadas · Valores em reais nominais (R$) · Carga de 07/12/2026',
    );
    expect(montarCartoesGastos(c).map((x) => x.valor)).toEqual([
      'R$ 1.000,00',
      '2024',
      'DCA/Siconfi',
    ]);
    expect(descreverFonteGastos({ ...c, fonte: { ...c.fonte, dataCarga: null } })).toContain(
      'Data da carga não informada',
    );
  });
});
