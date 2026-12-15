import { describe, expect, it } from 'vitest';

import {
  ContaEducacao,
  PontoSerieGastoModel,
  SerieGastosEducacaoModel,
} from '../../../models/gastos-educacao.models';
import {
  OPCOES_CLASSIFICACAO,
  anosComLacuna,
  classificarSerieGastos,
  descreverFonteSerie,
  escalaMoeda,
  formatarMoedaCompacta,
  montarAvisosCobertura,
  montarFiguraGastos,
  montarLinhasSerieGastos,
} from './analise-temporal-gastos';

const CLASSIFICACOES: Record<ContaEducacao, string> = {
  '12': 'Educação (total da função)',
  '12.361': 'Ensino Fundamental',
  '12.362': 'Ensino Médio',
  '12.364': 'Ensino Superior',
};

type PontoTeste = Omit<PontoSerieGastoModel, 'disponibilidade'> &
  Partial<Pick<PontoSerieGastoModel, 'disponibilidade'>>;

/** Sem `disponibilidade`, valor nulo é conta não declarada e o resto é declarado. */
const comDisponibilidade = (pontos: PontoTeste[]): PontoSerieGastoModel[] =>
  pontos.map((p) => ({
    ...p,
    disponibilidade: p.disponibilidade ?? (p.valor === null ? 'sem_linha' : 'declarado'),
  }));

const serie = (pontos: PontoTeste[], conta: ContaEducacao = '12'): SerieGastosEducacaoModel => ({
  municipio: { codigo: 1504604, nome: 'Mocajuba' },
  conta,
  classificacao: CLASSIFICACOES[conta],
  fonte: { nome: 'DCA/Siconfi', anexo: 'I-E', dataCarga: '2026-12-07' },
  estagio: 'liquidada',
  recorteContabil: 'recorte_sintetico',
  unidade: 'BRL',
  cobertura: pontos.length
    ? { anoInicio: pontos[0].ano, anoFim: pontos[pontos.length - 1].ano }
    : null,
  pontos: comDisponibilidade(pontos),
  ficticio: false,
});

const MOCAJUBA = serie([
  { ano: 2023, valor: 80_367_001.92 },
  { ano: 2024, valor: 81_320_923.06 },
]);

describe('analise-temporal-gastos (FE23)', () => {
  it('oferece as quatro classificações com o código da conta', () => {
    expect(OPCOES_CLASSIFICACAO.map((o) => o.value)).toEqual(['12', '12.361', '12.362', '12.364']);
    expect(OPCOES_CLASSIFICACAO[1].label).toBe('Ensino Fundamental · 12.361');
  });

  it('classifica a série pelo número de exercícios com valor', () => {
    expect(classificarSerieGastos(serie([]))).toBe('sem_exercicios');
    expect(classificarSerieGastos(serie([{ ano: 2023, valor: null }]))).toBe('sem_valores');
    expect(
      classificarSerieGastos(
        serie([
          { ano: 2023, valor: null },
          { ano: 2024, valor: 0 },
        ]),
      ),
    ).toBe('exercicio_unico');
    expect(classificarSerieGastos(MOCAJUBA)).toBe('serie');
  });

  it('só chama de lacuna o ano sem informação entre anos com valor', () => {
    const s = serie([
      { ano: 2021, valor: null },
      { ano: 2022, valor: 10 },
      { ano: 2023, valor: null },
      { ano: 2024, valor: 12 },
      { ano: 2025, valor: null },
    ]);
    expect(anosComLacuna(s)).toEqual([2023]);
  });

  it('plota lacuna como null (interrompe a linha) e zero declarado como zero', () => {
    const figura = montarFiguraGastos(
      serie([
        { ano: 2022, valor: 2_000_000 },
        { ano: 2023, valor: null },
        { ano: 2024, valor: 0 },
      ]),
    );
    const linha = figura?.data[0];
    expect(linha?.['x']).toEqual([2022, 2023, 2024]);
    expect(linha?.['y']).toEqual([2, null, 0]);
    expect(linha?.['connectgaps']).toBe(false);
    expect(linha?.['customdata'][1]).toContain('Sem informação');
    expect(linha?.['customdata'][2]).toContain('R$ 0,00');
    expect(figura?.layout['yaxis'].title.text).toBe('R$ milhões (nominais)');
    expect(figura?.layout['xaxis'].tickvals).toEqual([2022, 2023, 2024]);
  });

  it('sem rótulos, mostra só linha e marcadores', () => {
    expect(montarFiguraGastos(MOCAJUBA)?.data[0]['mode']).toBe('lines+markers+text');
    expect(montarFiguraGastos(MOCAJUBA, false)?.data[0]['mode']).toBe('lines+markers');
  });

  it('não monta figura sem nenhum valor', () => {
    expect(montarFiguraGastos(serie([]))).toBeNull();
    expect(montarFiguraGastos(serie([{ ano: 2023, valor: null }]))).toBeNull();
  });

  it('escolhe a escala do eixo pelo maior valor', () => {
    expect(escalaMoeda(81_320_923.06).eixo).toBe('R$ milhões (nominais)');
    expect(escalaMoeda(33_758.1).eixo).toBe('R$ mil (nominais)');
    expect(escalaMoeda(500).eixo).toBe('R$ (nominais)');
    expect(formatarMoedaCompacta(81_320_923.06, escalaMoeda(81_320_923.06))).toBe('R$ 81,3 mi');
    expect(formatarMoedaCompacta(0, escalaMoeda(81_320_923.06))).toBe('R$ 0,00');
  });

  it('a tabela mostra os anos em ordem, valores exatos, motivo da ausência, zero e variação', () => {
    const linhas = montarLinhasSerieGastos(
      serie([
        { ano: 2022, valor: 100 },
        { ano: 2023, valor: 110 },
        { ano: 2024, valor: null, disponibilidade: 'lacuna' },
        { ano: 2025, valor: 0 },
      ]),
    );
    expect(linhas.map((l) => l.ano)).toEqual([2022, 2023, 2024, 2025]);
    expect(linhas[0]).toMatchObject({ valor: 'R$ 100,00', variacao: '—', observacao: null });
    expect(linhas[1].variacao).toBe('+10,00%');
    expect(linhas[2]).toMatchObject({ valor: 'Sem informação', semValor: true, variacao: '—' });
    expect(linhas[2].observacao).toBe('Sem registro na carga do exercício');
    expect(linhas[3]).toMatchObject({ valor: 'R$ 0,00', observacao: 'Zero declarado' });
    expect(montarLinhasSerieGastos(MOCAJUBA)[1].variacao).toBe('+1,19%');
    // Cada estado da BE20 tem o seu motivo; nenhum vira R$ 0,00.
    const motivos = montarLinhasSerieGastos(
      serie([
        { ano: 2022, valor: null, disponibilidade: 'sem_linha' },
        { ano: 2023, valor: null, disponibilidade: 'sem_valor' },
        { ano: 2024, valor: 1 },
        { ano: 2025, valor: null, disponibilidade: 'anexo_sem_linhas' },
      ]),
    );
    expect(motivos.map((l) => l.observacao)).toEqual([
      'Conta não declarada no exercício',
      'Conta sem valor publicado',
      null,
      'Anexo I-E sem dados no exercício',
    ]);
    expect(motivos.filter((l) => l.semValor).map((l) => l.valor)).toEqual(
      Array(3).fill('Sem informação'),
    );
  });

  it('avisa o intervalo, as lacunas e a limitação de um único exercício', () => {
    expect(montarAvisosCobertura(MOCAJUBA)).toEqual([
      'Exercícios carregados para o município: 2023 a 2024.',
    ]);

    const comLacuna = montarAvisosCobertura(
      serie([
        { ano: 2022, valor: 1 },
        { ano: 2023, valor: null },
        { ano: 2024, valor: 2 },
      ]),
    );
    expect(comLacuna[1]).toBe(
      'Sem informação em 2023: a linha é interrompida nesse ano, que não equivale a R$ 0,00.',
    );

    const unico = montarAvisosCobertura(serie([{ ano: 2024, valor: 5 }]));
    expect(unico).toContain(
      'Só há informação de 2024. Com um único exercício não é possível comparar a evolução dos gastos.',
    );

    expect(montarAvisosCobertura(serie([]))).toEqual([]);
  });

  it('avisa a cobertura parcial de Ensino Médio e Superior e anos vazios nas pontas', () => {
    const avisos = montarAvisosCobertura(
      serie(
        [
          { ano: 2022, valor: null },
          { ano: 2023, valor: 3 },
          { ano: 2024, valor: 4 },
        ],
        '12.364',
      ),
    );
    expect(avisos).toContain('Sem informação de Ensino Superior em 2022.');
    expect(avisos.at(-1)).toContain('cobertura parcial');
    expect(montarAvisosCobertura(MOCAJUBA).join(' ')).not.toContain('cobertura parcial');
  });

  it('descreve fonte, conta, estágio, unidade e carga', () => {
    expect(descreverFonteSerie(MOCAJUBA)).toBe(
      'Fonte: DCA/Siconfi, Anexo I-E · Conta 12 · Despesas liquidadas · Valores em reais nominais (R$) · Carga de 07/12/2026',
    );
  });
});
