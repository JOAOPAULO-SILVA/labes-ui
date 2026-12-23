import { describe, expect, it } from 'vitest';

import { mapComparacaoGastosEscola } from '../../../mappers/gastos-escola.mapper';
import amostras from '../../../mocks/gastos-escola-be21.json';
import { GastosEscolaResponseDto } from '../../../models/gastos-educacao.contrato';
import {
  ComparacaoGastosEscolaModel,
  PontoGastosEscolaModel,
  ReferenciaParesGastosModel,
} from '../../../models/gastos-escola.models';
import {
  OPCOES_CONTA_ESCOLA,
  OPCOES_INDICADOR_ESCOLA,
  descreverCobertura,
  descreverFontesGastosEscola,
  listarAnos,
  montarAvisosGastosEscola,
  montarFiguraGastoEscola,
  montarFiguraIndicadorEscola,
  montarLinhasGastosEscola,
} from './analise-escola-gastos';

/** Respostas reais da BE21, já mapeadas. */
const mapear = (dto: unknown) => mapComparacaoGastosEscola(dto as GastosEscolaResponseDto, false);
/** Mocajuba, Ensino Fundamental, Infraestrutura, 2022–2025 (2025 com anexo sem linhas). */
const REAL = mapear(amostras.completa);
/** Mocajuba, total da Educação, Conectividade: índice zero, ano sem vínculo e cobertura parcial. */
const COM_LACUNAS = mapear(amostras.conectividadeComLacunas);
/** Bragança, total da Educação, Acessibilidade: região sem outro município do SIE. */
const SEM_PARES = mapear(amostras.semPares);

const referencia = (
  parcial: Partial<ReferenciaParesGastosModel> = {},
): ReferenciaParesGastosModel => ({
  media: 10,
  unidade: 'BRL',
  disponibilidade: 'disponivel',
  paresValidos: 1,
  paresElegiveis: 1,
  ...parcial,
});

const ponto = (
  ano: number,
  parcial: Partial<PontoGastosEscolaModel> = {},
): PontoGastosEscolaModel => ({
  ano,
  gastoMunicipal: 1_000_000,
  disponibilidadeGasto: 'declarado',
  referenciaRegional: referencia({ media: 2_000_000 }),
  municipiosComDados: [1502103],
  indiceEscola: 60,
  coberturaIndicador: { positivos: 6, validos: 10, total: 10 },
  situacaoEscola: 'disponivel',
  referenciaEscolas: referencia({ media: 50, unidade: '%' }),
  comparavel: true,
  ...parcial,
});

const comPontos = (pontos: PontoGastosEscolaModel[]): ComparacaoGastosEscolaModel => ({
  ...REAL,
  anoInicio: pontos[0].ano,
  anoFim: pontos[pontos.length - 1].ano,
  pontos,
});

type Linha = {
  name: string;
  x: number[];
  y: (number | null)[];
  mode: string;
  text: string[];
  customdata: string[];
};
const linhas = (figura: { data: unknown[] } | null) => (figura?.data ?? []) as Linha[];

describe('analise-escola-gastos (FE24)', () => {
  it('oferece só as contas da BE21 e os três indicadores escolares', () => {
    expect(OPCOES_CONTA_ESCOLA).toEqual([
      { label: 'Educação (total da função) · 12', value: '12' },
      { label: 'Ensino Fundamental · 12.361', value: '12.361' },
    ]);
    expect(OPCOES_INDICADOR_ESCOLA.map((o) => o.value)).toEqual([
      'infraestrutura',
      'acessibilidade',
      'conectividade',
    ]);
  });

  it('lista anos em português', () => {
    expect(listarAnos([2024])).toBe('2024');
    expect(listarAnos([2022, 2023])).toBe('2022 e 2023');
    expect(listarAnos([2022, 2023, 2025])).toBe('2022, 2023 e 2025');
  });

  it('descreve a cobertura do indicador, com os itens sem resposta quando houver', () => {
    expect(descreverCobertura({ positivos: 9, validos: 17, total: 17 })).toBe(
      '9 de 17 respostas positivas',
    );
    expect(descreverCobertura({ positivos: 0, validos: 12, total: 13 })).toBe(
      '0 de 12 respostas positivas · 12 de 13 itens respondidos',
    );
  });

  describe('gráfico da despesa', () => {
    it('município e média regional em R$ milhões, com a lacuna de 2025 interrompendo a linha', () => {
      const figura = montarFiguraGastoEscola(REAL);
      const [municipio, regional] = linhas(figura);
      expect(municipio.name).toBe('Mocajuba');
      expect(regional.name).toBe('Média da região de Cametá');
      expect(municipio.x).toEqual([2022, 2023, 2024, 2025]);
      expect(municipio.y[2]).toBeCloseTo(68.79991683, 6);
      expect(municipio.y[3]).toBeNull();
      expect(regional.y[3]).toBeCloseTo(111.9957611, 6);
      expect(municipio.text).toEqual(['R$ 53,9 mi', 'R$ 70,5 mi', 'R$ 68,8 mi', '']);
      expect(municipio.customdata[2]).toContain('R$ 68.799.916,83');
      expect(regional.customdata[0]).toContain('3 de 3 municípios com dados');
      expect(figura?.layout?.['yaxis']).toMatchObject({ title: { text: 'R$ milhões (nominais)' } });
      expect(regional).toMatchObject({ connectgaps: false, line: { dash: 'dash' } });
    });

    it('o eixo considera o maior valor das duas linhas (a média regional passa o município)', () => {
      const yaxis = montarFiguraGastoEscola(REAL)?.layout?.['yaxis'] as { range: number[] };
      expect(yaxis.range[1]).toBeGreaterThan(145.95163199);
    });

    it('zero declarado é plotado como zero', () => {
      const figura = montarFiguraGastoEscola(
        comPontos([ponto(2022, { gastoMunicipal: 0 }), ponto(2023)]),
      );
      expect(linhas(figura)[0].y[0]).toBe(0);
      expect(linhas(figura)[0].text[0]).toBe('R$ 0,00');
    });

    it('sem nenhum valor nas duas linhas, não há figura', () => {
      const vazio = ponto(2022, {
        gastoMunicipal: null,
        disponibilidadeGasto: 'lacuna',
        referenciaRegional: referencia({
          media: null,
          disponibilidade: 'sem_pares',
          paresValidos: 0,
          paresElegiveis: 0,
        }),
      });
      expect(montarFiguraGastoEscola(comPontos([vazio, { ...vazio, ano: 2023 }]))).toBeNull();
    });

    it('em tela compacta, tira os rótulos dos pontos e mantém o tooltip', () => {
      const [municipio] = linhas(montarFiguraGastoEscola(REAL, false));
      expect(municipio.mode).toBe('lines+markers');
      expect(municipio.customdata[0]).toContain('R$ 53.872.412,19');
    });
  });

  describe('gráfico do indicador', () => {
    it('escola e demais escolas em % de respostas positivas, no mesmo eixo de anos', () => {
      const figura = montarFiguraIndicadorEscola(REAL);
      const [escola, rede] = linhas(figura);
      expect(escola.name).toBe('Escola selecionada');
      expect(rede.name).toBe('Média das demais escolas municipais');
      expect(escola.y).toEqual([52.94, 52.94, 52.94, 52.94]);
      expect(rede.y).toEqual([24.26, 25.78, 26.27, 24.75]);
      expect(escola.customdata[0]).toContain('9 de 17 respostas positivas');
      expect(rede.customdata[0]).toContain('48 de 48 escolas com dados');
      const gasto = montarFiguraGastoEscola(REAL);
      expect(figura?.layout?.['xaxis']).toEqual(gasto?.layout?.['xaxis']);
      expect(figura?.layout?.['margin']).toEqual(gasto?.layout?.['margin']);
      expect(figura?.layout?.['yaxis']).toMatchObject({
        range: [0, 100],
        ticksuffix: '%',
        title: { text: '% de respostas positivas' },
      });
      // Duas linhas em cada gráfico: as duas legendas aparecem.
      expect(figura?.layout?.['showlegend']).toBe(true);
      expect(gasto?.layout?.['showlegend']).toBe(true);
    });

    it('índice zero é plotado e o ano sem vínculo interrompe a linha', () => {
      const [escola, rede] = linhas(montarFiguraIndicadorEscola(COM_LACUNAS));
      expect(escola.y).toEqual([30.77, 0, null, 8.33]);
      expect(rede.y[2]).toBeNull();
    });

    it('sem índice da escola nem da rede, não há figura', () => {
      const semIndice = ponto(2022, {
        indiceEscola: null,
        coberturaIndicador: null,
        situacaoEscola: 'sem_dados',
        referenciaEscolas: referencia({
          media: null,
          unidade: '%',
          disponibilidade: 'sem_pares',
          paresValidos: 0,
          paresElegiveis: 0,
        }),
        comparavel: false,
      });
      expect(
        montarFiguraIndicadorEscola(comPontos([semIndice, { ...semIndice, ano: 2023 }])),
      ).toBeNull();
    });
  });

  describe('tabela', () => {
    it('mostra a resposta real ano a ano, com pares e cobertura', () => {
      const tabela = montarLinhasGastosEscola(REAL);
      expect(tabela.map((l) => l.ano)).toEqual([2022, 2023, 2024, 2025]);
      expect(tabela[0]).toEqual({
        ano: 2022,
        gasto: 'R$ 53.872.412,19',
        gastoObs: null,
        gastoAusente: false,
        regional: 'R$ 144.240.415,14',
        regionalObs: '3 de 3 municípios com dados',
        indice: '52,94%',
        indiceObs: '9 de 17 respostas positivas',
        indiceAusente: false,
        rede: '24,26%',
        redeObs: '48 de 48 escolas com dados',
        comparavel: true,
      });
      expect(tabela[3]).toMatchObject({
        gasto: 'Sem informação',
        gastoObs: 'Anexo I-E sem dados no exercício',
        gastoAusente: true,
        regional: 'R$ 111.995.761,10',
        comparavel: false,
      });
    });

    it('índice zero, cobertura parcial e ano sem vínculo', () => {
      const [, zero, semVinculo, parcial] = montarLinhasGastosEscola(COM_LACUNAS);
      expect(zero).toMatchObject({
        indice: '0,00%',
        indiceObs: '0 de 12 respostas positivas · 12 de 13 itens respondidos',
      });
      expect(semVinculo).toMatchObject({
        indice: 'Sem dados',
        indiceObs: 'Sem vínculo elegível no ano',
        indiceAusente: true,
        rede: 'Sem referência',
        redeObs: null,
        comparavel: false,
      });
      expect(parcial.indiceObs).toBe('1 de 12 respostas positivas · 12 de 13 itens respondidos');
    });

    it('distingue zero declarado, região sem pares, par único sem valor e item sem resposta', () => {
      const [zero, unico, semResposta] = montarLinhasGastosEscola(
        comPontos([
          ponto(2022, { gastoMunicipal: 0 }),
          ponto(2023, {
            referenciaRegional: referencia({
              media: null,
              disponibilidade: 'sem_pares_validos',
              paresValidos: 0,
              paresElegiveis: 1,
            }),
          }),
          ponto(2024, {
            indiceEscola: null,
            coberturaIndicador: { positivos: 0, validos: 0, total: 13 },
            situacaoEscola: 'sem_dados',
            comparavel: false,
          }),
        ]),
      );
      // Zero declarado é valor: não aparece como ausência.
      expect(zero).toMatchObject({
        gasto: 'R$ 0,00',
        gastoObs: 'Zero declarado',
        gastoAusente: false,
      });
      expect(unico).toMatchObject({
        regional: 'Sem referência',
        regionalObs: 'O único município da região não tem valor',
      });
      expect(semResposta.indiceObs).toBe('Nenhum dos 13 itens teve resposta válida');
      expect(montarLinhasGastosEscola(SEM_PARES)[0]).toMatchObject({
        regional: 'Sem referência',
        regionalObs: 'Sem outro município do SIE na região',
        indiceObs: '1 de 9 respostas positivas · 9 de 10 itens respondidos',
      });
    });
  });

  describe('avisos', () => {
    it('resposta real: anos comparáveis e a lacuna de 2025', () => {
      expect(montarAvisosGastosEscola(REAL)).toEqual([
        'Despesa municipal e indicador da escola aparecem juntos em 3 de 4 exercícios.',
        'Sem despesa declarada de Ensino Fundamental em 2025: a linha do município é interrompida e o ano não equivale a R$ 0,00.',
      ]);
    });

    it('resposta real com lacunas: ano sem vínculo e cobertura parcial', () => {
      expect(montarAvisosGastosEscola(COM_LACUNAS)).toEqual([
        'Despesa municipal e indicador da escola aparecem juntos em 2 de 4 exercícios.',
        'Sem despesa declarada de Educação (total da função) em 2025: a linha do município é interrompida e o ano não equivale a R$ 0,00.',
        'A escola não tinha vínculo elegível em 2024 (rede municipal com Ensino Fundamental).',
        'Em 2023 e 2025, parte dos itens de Conectividade da escola ficou sem resposta válida: o percentual considera só os itens respondidos.',
      ]);
    });

    it('região sem outro município do SIE', () => {
      expect(montarAvisosGastosEscola(SEM_PARES)).toEqual([
        'A região imediata de Bragança não tem outro município no SIE, então não há média regional.',
        'Em 2022, 2023, 2024 e 2025, parte dos itens de Acessibilidade da escola ficou sem resposta válida: o percentual considera só os itens respondidos.',
      ]);
    });

    it('nenhum ou um único ano comparável', () => {
      const semIndice = (ano: number) =>
        ponto(ano, {
          indiceEscola: null,
          coberturaIndicador: null,
          situacaoEscola: 'sem_dados',
          comparavel: false,
        });
      expect(montarAvisosGastosEscola(comPontos([semIndice(2022), semIndice(2023)]))[0]).toBe(
        'Nenhum exercício do período tem, ao mesmo tempo, despesa municipal e indicador da escola.',
      );
      expect(montarAvisosGastosEscola(comPontos([ponto(2022), semIndice(2023)]))[0]).toBe(
        'Só um exercício tem despesa municipal e indicador da escola: com um único ano, a evolução não pode ser comparada.',
      );
    });

    it('sem média regional em parte dos anos e sem outras escolas com informação', () => {
      const avisos = montarAvisosGastosEscola(
        comPontos([
          ponto(2022),
          ponto(2023, {
            referenciaRegional: referencia({
              media: null,
              disponibilidade: 'sem_pares_validos',
              paresValidos: 0,
              paresElegiveis: 2,
            }),
            referenciaEscolas: referencia({
              media: null,
              unidade: '%',
              disponibilidade: 'sem_pares_validos',
              paresValidos: 0,
              paresElegiveis: 3,
            }),
          }),
        ]),
      );
      expect(avisos).toEqual([
        'Sem média regional em 2023.',
        'Sem outras escolas municipais com informação em 2023.',
      ]);
    });

    it('sem nenhuma ressalva, não há avisos', () => {
      expect(montarAvisosGastosEscola(comPontos([ponto(2022), ponto(2023)]))).toEqual([]);
    });
  });

  it('descreve as três fontes da resposta', () => {
    expect(descreverFontesGastosEscola(REAL)).toEqual([
      'Despesa municipal: DCA/Siconfi, Anexo I-E · Conta 12.361 · Despesas liquidadas · Reais nominais (R$) · Carga de 15/12/2026',
      'Região imediata: IBGE, Divisão Regional do Brasil 2017, recorte do SIE',
      'Indicador escolar (Infraestrutura): Censo Escolar/INEP, infraestrutura. Percentual de respostas positivas entre respostas 0 ou 1, com pesos iguais (17 itens).',
    ]);
  });
});
