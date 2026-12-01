import { describe, expect, it } from 'vitest';

import {
  CATALOGO_INDICADORES_DISTORCAO,
  EstadoTaxaDistorcao,
  VisaoGeralDistorcaoModel,
} from '../../../models/distorcao-idade-serie.models';
import {
  FILTROS_VISAO_GERAL_DISTORCAO_PADRAO,
  classificarVisaoGeral,
  descreverFonteVisaoGeral,
  montarCartoesVisaoGeral,
  montarCartoesVisaoGeralVazios,
  montarFiguraVisaoGeral,
  montarTabelaVisaoGeral,
  resumoFiltrosVisaoGeral,
} from './visao-geral-distorcao';

type Taxa = { valor: number | null; estado: EstadoTaxaDistorcao };

const FONTE = {
  nome: 'INEP — Taxas de Distorção Idade-Série',
  url: null,
  anosReferencia: [2022, 2023, 2024, 2025],
  dataCarga: '2026-11-30',
};

/** Visão com as 17 medidas; `taxas` troca algumas pela chave. */
const visao = (
  taxas: Record<string, Taxa> = {},
  padrao: Taxa = { valor: 20, estado: 'disponivel' },
): VisaoGeralDistorcaoModel => ({
  municipio: { codigo: 1500107, nome: 'Abaetetuba' },
  ano: 2025,
  dependencia: 'Total',
  localizacao: 'Total',
  taxas: CATALOGO_INDICADORES_DISTORCAO.map((indicador) => ({
    indicador,
    ...(taxas[indicador.chave] ?? padrao),
  })),
  fonte: FONTE,
  metodologia: {
    versao: 'distorcao-idade-serie-v1-provisoria',
    homologada: false,
    definicao: 'Definição.',
    precisaoCasasDecimais: 1,
    avisos: [],
  },
  ficticio: false,
});

const SEM_REGISTRO: Taxa = { valor: null, estado: 'sem_registro' };
const NAO_INFORMADO: Taxa = { valor: null, estado: 'nao_informado' };

describe('visão geral da distorção idade-série (FE18)', () => {
  it('quatro cartões das etapas no ano, com 0,0% válido e "Sem dados" na ausência', () => {
    const cartoes = montarCartoesVisaoGeral(
      visao({
        fundamental_total: { valor: 17, estado: 'disponivel' },
        fundamental_anos_iniciais: { valor: 0, estado: 'disponivel' },
        fundamental_anos_finais: NAO_INFORMADO,
        medio_total: SEM_REGISTRO,
      }),
    );
    expect(cartoes.map((c) => [c.titulo, c.valor, c.descricao])).toEqual([
      ['Fundamental (total) · 2025', '17,0%', 'Taxa oficial do INEP'],
      ['Anos iniciais (EF) · 2025', '0,0%', 'Taxa oficial do INEP'],
      ['Anos finais (EF) · 2025', 'Sem dados', 'Não informado pelo INEP'],
      ['Médio (total) · 2025', 'Sem dados', 'Sem registro neste recorte'],
    ]);
  });

  it('com dados fictícios, o cartão nunca diz "Taxa oficial do INEP"', () => {
    const cartoes = montarCartoesVisaoGeral({ ...visao(), ficticio: true });
    expect(cartoes.map((c) => c.descricao)).toEqual(Array(4).fill('Valor simulado (prévia)'));
  });

  it('cartões vazios antes da consulta, com o ano padrão', () => {
    expect(
      montarCartoesVisaoGeralVazios(2025, 'Selecione um município').map((c) => [
        c.titulo,
        c.valor,
        c.descricao,
      ]),
    ).toEqual([
      ['Fundamental (total) · 2025', '—', 'Selecione um município'],
      ['Anos iniciais (EF) · 2025', '—', 'Selecione um município'],
      ['Anos finais (EF) · 2025', '—', 'Selecione um município'],
      ['Médio (total) · 2025', '—', 'Selecione um município'],
    ]);
  });

  it('classifica: com taxas, só sem registro ou registros sem taxa', () => {
    expect(classificarVisaoGeral(visao().taxas)).toBe('com_taxas');
    expect(classificarVisaoGeral(visao({}, { valor: 0, estado: 'disponivel' }).taxas)).toBe(
      'com_taxas',
    );
    expect(classificarVisaoGeral(visao({}, SEM_REGISTRO).taxas)).toBe('sem_registro');
    expect(classificarVisaoGeral(visao({ medio_total: NAO_INFORMADO }, SEM_REGISTRO).taxas)).toBe(
      'sem_taxas',
    );
  });

  it('gráfico de barras: etapas e séries na ordem do catálogo, sem barra para ausência', () => {
    const figura = montarFiguraVisaoGeral(
      visao({ fundamental_1_ano: { valor: 0, estado: 'disponivel' }, medio_4_serie: SEM_REGISTRO }),
    );
    const [fundamental, medio] = figura.data;
    expect(fundamental['name']).toBe('Ensino Fundamental');
    expect(fundamental['y']).toHaveLength(12);
    expect((fundamental['x'] as unknown[])[3]).toBe(0);
    expect((fundamental['text'] as string[])[3]).toBe('0,0%');
    expect(medio['name']).toBe('Ensino Médio');
    expect(medio['x']).toEqual([20, 20, 20, 20, null]);
    expect(figura.layout['xaxis'].range).toEqual([0, 100]);
    expect(figura.layout['yaxis'].categoryarray).toHaveLength(17);
    expect(figura.layout['annotations']).toEqual([
      expect.objectContaining({ y: '4ª série (EM)', text: 'Sem dados' }),
    ]);
    expect((medio['hovertext'] as string[])[4]).toBe(
      '<b>Ensino Médio — 4ª série</b><br>Ano: 2025<br>Taxa: Sem dados<br>Abaetetuba · 2025 · Total · Total',
    );
  });

  it('tabela agrupada por etapa, com totais em destaque e o motivo da ausência', () => {
    const [fundamental, medio] = montarTabelaVisaoGeral(
      visao({ fundamental_9_ano: NAO_INFORMADO }),
    );
    expect(fundamental.etapa).toBe('Ensino Fundamental');
    expect(fundamental.linhas[0]).toEqual({
      rotulo: 'Ensino Fundamental — total',
      valor: '20,0%',
      detalhe: null,
      destaque: true,
    });
    expect(fundamental.linhas[11]).toEqual({
      rotulo: 'Ensino Fundamental — 9º ano',
      valor: 'Sem dados',
      detalhe: 'Não informado pelo INEP',
      destaque: false,
    });
    expect(medio.linhas.map((l) => l.rotulo)).toEqual([
      'Ensino Médio — total',
      'Ensino Médio — 1ª série',
      'Ensino Médio — 2ª série',
      'Ensino Médio — 3ª série',
      'Ensino Médio — 4ª série',
    ]);
  });

  it('resumo dos filtros no celular, no formato da REQ08', () => {
    expect(resumoFiltrosVisaoGeral(FILTROS_VISAO_GERAL_DISTORCAO_PADRAO, null, 2025)).toBe(
      'Selecione um município · 2025 · Dependência Total · Localização Total',
    );
    expect(
      resumoFiltrosVisaoGeral(
        { municipio: 1500800, dependencia: 'Municipal', localizacao: 'Rural', ano: 2023 },
        'Ananindeua',
        2025,
      ),
    ).toBe('Ananindeua · 2023 · Dependência Municipal · Localização Rural');
  });

  it('fonte e ano de referência visíveis, com a data da carga quando houver', () => {
    expect(descreverFonteVisaoGeral(FONTE, 2025)).toBe(
      'Fonte: INEP — Taxas de Distorção Idade-Série · Ano de referência: 2025 · Dados carregados em 30/11/2026',
    );
    expect(descreverFonteVisaoGeral({ ...FONTE, dataCarga: null }, 2024)).toBe(
      'Fonte: INEP — Taxas de Distorção Idade-Série · Ano de referência: 2024',
    );
  });
});
