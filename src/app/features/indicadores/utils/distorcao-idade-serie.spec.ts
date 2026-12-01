import { describe, expect, it } from 'vitest';

import { PontoDistorcaoModel } from '../models/distorcao-idade-serie.models';
import {
  descreverVariacao,
  diferencaEmPontos,
  formatarPontosPercentuais,
  formatarTaxa,
  formatarTaxaOuEstado,
  montarVariacao,
  tendenciaDaVariacao,
} from './distorcao-idade-serie';

const disponivel = (ano: number, valor: number): PontoDistorcaoModel => ({
  ano,
  valor,
  estado: 'disponivel',
});
const naoInformado = (ano: number): PontoDistorcaoModel => ({
  ano,
  valor: null,
  estado: 'nao_informado',
});
const semRegistro = (ano: number): PontoDistorcaoModel => ({
  ano,
  valor: null,
  estado: 'sem_registro',
});

describe('formatação das taxas (distorção idade-série)', () => {
  it('usa sempre a precisão oficial, em pt-BR, e 0 vira "0,0%"', () => {
    expect(formatarTaxa(23.7)).toBe('23,7%');
    expect(formatarTaxa(23)).toBe('23,0%');
    expect(formatarTaxa(0)).toBe('0,0%');
    expect(formatarTaxa(12.345, 2)).toBe('12,35%');
  });

  it('distingue 0%, "não informado" e "sem registro"', () => {
    expect(formatarTaxaOuEstado({ valor: 0, estado: 'disponivel' })).toBe('0,0%');
    expect(formatarTaxaOuEstado({ valor: null, estado: 'nao_informado' })).toBe(
      'Não informado pelo INEP',
    );
    expect(formatarTaxaOuEstado({ valor: null, estado: 'sem_registro' })).toBe(
      'Sem registro neste recorte',
    );
  });

  it('formata pontos percentuais com sinal tipográfico', () => {
    expect(formatarPontosPercentuais(2.3)).toBe('+2,3 p.p.');
    expect(formatarPontosPercentuais(-4.3)).toBe('−4,3 p.p.');
    expect(formatarPontosPercentuais(0)).toBe('0,0 p.p.');
  });
});

describe('diferencaEmPontos', () => {
  it('não carrega erro de ponto flutuante', () => {
    expect(diferencaEmPontos(29.8, 34.1)).toBe(-4.3);
    expect(diferencaEmPontos(0.3, 0.1)).toBe(0.2);
    expect(diferencaEmPontos(10, 10)).toBe(0);
    expect(Object.is(diferencaEmPontos(10, 10), -0)).toBe(false);
  });

  it('indica a tendência pelo sinal', () => {
    expect(tendenciaDaVariacao(1.2)).toBe('aumento');
    expect(tendenciaDaVariacao(-0.1)).toBe('reducao');
    expect(tendenciaDaVariacao(0)).toBe('estavel');
  });
});

describe('montarVariacao (extremos do intervalo)', () => {
  it('calcula final − inicial quando os dois extremos têm taxa, inclusive 0', () => {
    const v = montarVariacao(
      [disponivel(2022, 0), naoInformado(2023), disponivel(2024, 1.5)],
      2022,
      2024,
    );
    expect(v.pontosPercentuais).toBe(1.5);
    expect(v.motivo).toBeNull();
  });

  it('prefere o valor já calculado pela API', () => {
    const v = montarVariacao([disponivel(2022, 34.1), disponivel(2025, 29.8)], 2022, 2025, -4.3);
    expect(v.pontosPercentuais).toBe(-4.3);
  });

  it('não usa o ano mais próximo com dado quando um extremo falta', () => {
    const v = montarVariacao(
      [naoInformado(2022), disponivel(2023, 20), disponivel(2024, 18)],
      2022,
      2024,
    );
    expect(v.pontosPercentuais).toBeNull();
    expect(v.motivo).toBe('taxa_inicial_indisponivel');
  });

  it('informa qual extremo faltou', () => {
    expect(montarVariacao([disponivel(2022, 20), semRegistro(2023)], 2022, 2023).motivo).toBe(
      'taxa_final_indisponivel',
    );
    expect(montarVariacao([semRegistro(2022), semRegistro(2023)], 2022, 2023).motivo).toBe(
      'ambas_indisponiveis',
    );
    expect(montarVariacao([], 2022, 2023).motivo).toBe('ambas_indisponiveis');
  });
});

describe('descreverVariacao', () => {
  it('descreve aumento, redução e estabilidade sem atribuir causa', () => {
    const pontos = (inicial: number, final: number) => [
      disponivel(2022, inicial),
      disponivel(2025, final),
    ];
    expect(descreverVariacao(montarVariacao(pontos(34.1, 29.8), 2022, 2025))).toBe(
      'Redução de 4,3 p.p. desde 2022',
    );
    expect(descreverVariacao(montarVariacao(pontos(10, 11.2), 2022, 2025))).toBe(
      'Aumento de 1,2 p.p. desde 2022',
    );
    expect(descreverVariacao(montarVariacao(pontos(10, 10), 2022, 2025))).toBe(
      'Sem variação desde 2022',
    );
  });

  it('explica a ausência com o ano e o estado do extremo', () => {
    const v = montarVariacao([naoInformado(2022), disponivel(2025, 20)], 2022, 2025);
    expect(descreverVariacao(v)).toBe('Variação indisponível (2022: não informado pelo INEP)');
  });
});
