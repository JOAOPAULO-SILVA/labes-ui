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
  descreverFontesGastosEscola,
  montarAvisosGastosEscola,
  montarFiguraGastoEscola,
  montarFiguraIndicadorEscola,
  montarLinhasGastosEscola,
} from './analise-escola-gastos';

/** Mocajuba, 2024–2025, Ensino Fundamental: resposta real da BE21 já mapeada. */
const REAL = mapComparacaoGastosEscola(amostras.completa as GastosEscolaResponseDto, false);
/** Bragança: região sem outro município do SIE. */
const SEM_PARES = mapComparacaoGastosEscola(amostras.semPares as GastosEscolaResponseDto, false);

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

type Linha = { name: string; x: number[]; y: (number | null)[]; mode: string; text: string[] };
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

  describe('gráfico da despesa', () => {
    it('município e média regional em R$ milhões, com a lacuna interrompendo a linha', () => {
      const figura = montarFiguraGastoEscola(REAL);
      const [municipio, regional] = linhas(figura);
      expect(municipio.name).toBe('Mocajuba');
      expect(regional.name).toBe('Média da região de Cametá');
      expect(municipio.x).toEqual([2024, 2025]);
      expect(municipio.y[0]).toBeCloseTo(68.79991683, 6);
      expect(municipio.y[1]).toBeNull();
      expect(regional.y[0]).toBeCloseTo(145.95163199, 6);
      expect(municipio.text).toEqual(['R$ 68,8 mi', '']);
      expect(figura?.layout?.['yaxis']).toMatchObject({ title: { text: 'R$ milhões (nominais)' } });
      expect(regional).toMatchObject({ connectgaps: false, line: { dash: 'dash' } });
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
      expect((municipio as unknown as { customdata: string[] }).customdata[0]).toContain(
        'R$ 68.799.916,83',
      );
    });
  });

  describe('gráfico do indicador', () => {
    it('escola e demais escolas em percentual, no mesmo eixo de anos do gráfico da despesa', () => {
      const figura = montarFiguraIndicadorEscola(REAL);
      const [escola, rede] = linhas(figura);
      expect(escola.name).toBe('Escola selecionada');
      expect(rede.name).toBe('Média das demais escolas municipais');
      expect(escola.y).toEqual([100, null]);
      expect(rede.y).toEqual([50, null]);
      const gasto = montarFiguraGastoEscola(REAL);
      expect(figura?.layout?.['xaxis']).toEqual(gasto?.layout?.['xaxis']);
      expect(figura?.layout?.['margin']).toEqual(gasto?.layout?.['margin']);
      // Duas linhas em cada gráfico: as duas legendas aparecem.
      expect(figura?.layout?.['showlegend']).toBe(true);
      expect(gasto?.layout?.['showlegend']).toBe(true);
      expect(figura?.layout?.['yaxis']).toMatchObject({ range: [0, 100], ticksuffix: '%' });
    });

    it('sem índice da escola nem da rede, não há figura', () => {
      const semIndice = ponto(2022, {
        indiceEscola: null,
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
    it('mostra a resposta real ano a ano, com os pares de cada média', () => {
      expect(montarLinhasGastosEscola(REAL)).toEqual([
        {
          ano: 2024,
          gasto: 'R$ 68.799.916,83',
          gastoObs: null,
          regional: 'R$ 145.951.631,99',
          regionalObs: '3 de 3 municípios com dados',
          indice: '100,00%',
          indiceObs: null,
          rede: '50,00%',
          redeObs: '2 de 2 escolas com dados',
          comparavel: true,
        },
        {
          ano: 2025,
          gasto: 'Sem informação',
          gastoObs: 'Anexo I-E sem dados no exercício',
          regional: 'R$ 111.995.761,10',
          regionalObs: '3 de 3 municípios com dados',
          indice: 'Sem dados',
          indiceObs: 'Sem informação no Censo Escolar',
          rede: 'Sem referência',
          redeObs: 'Nenhuma das 2 escolas tem valor',
          comparavel: false,
        },
      ]);
    });

    it('distingue zero declarado, região sem pares, par único sem valor e sem vínculo', () => {
      const [zero, unico, semVinculo] = montarLinhasGastosEscola(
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
            situacaoEscola: 'sem_vinculo',
            referenciaEscolas: referencia({
              media: null,
              unidade: '%',
              disponibilidade: 'lacuna',
              paresValidos: 0,
              paresElegiveis: null,
            }),
            comparavel: false,
          }),
        ]),
      );
      expect(zero).toMatchObject({ gasto: 'R$ 0,00', gastoObs: 'Zero declarado' });
      expect(unico).toMatchObject({
        regional: 'Sem referência',
        regionalObs: 'O único município da região não tem valor',
      });
      expect(semVinculo).toMatchObject({
        indice: 'Sem dados',
        indiceObs: 'Sem vínculo elegível no ano',
        rede: 'Sem referência',
        redeObs: null,
      });
      expect(montarLinhasGastosEscola(SEM_PARES)[0]).toMatchObject({
        regional: 'Sem referência',
        regionalObs: 'Sem outro município do SIE na região',
        redeObs: 'Sem outra escola municipal elegível',
      });
    });
  });

  describe('avisos', () => {
    it('resposta real: um único ano comparável, despesa e índices ausentes em 2025', () => {
      expect(montarAvisosGastosEscola(REAL)).toEqual([
        'Só um exercício tem despesa municipal e índice da escola: com um único ano, a evolução não pode ser comparada.',
        'Sem despesa declarada de Ensino Fundamental em 2025: a linha do município é interrompida e o ano não equivale a R$ 0,00.',
        'Sem informação de Infraestrutura da escola no Censo Escolar em 2025.',
        'Sem outras escolas municipais com informação em 2025.',
      ]);
    });

    it('região sem outro município do SIE e nenhum ano comparável', () => {
      const avisos = montarAvisosGastosEscola(SEM_PARES);
      expect(avisos[0]).toBe(
        'Nenhum exercício do período tem, ao mesmo tempo, despesa municipal e índice da escola.',
      );
      expect(avisos).toContain(
        'A região imediata de Bragança não tem outro município no SIE, então não há média regional.',
      );
    });

    it('conta os anos comparáveis, lista os anos em português e aponta a falta de vínculo', () => {
      const avisos = montarAvisosGastosEscola(
        comPontos([
          ponto(2022, { indiceEscola: null, situacaoEscola: 'sem_vinculo', comparavel: false }),
          ponto(2023),
          ponto(2024),
          ponto(2025, {
            referenciaRegional: referencia({
              media: null,
              disponibilidade: 'sem_pares_validos',
              paresValidos: 0,
              paresElegiveis: 2,
            }),
          }),
        ]),
      );
      expect(avisos).toEqual([
        'Despesa municipal e índice da escola aparecem juntos em 3 de 4 exercícios.',
        'Sem média regional em 2025.',
        'A escola não tinha vínculo elegível em 2022 (rede municipal com Ensino Fundamental).',
      ]);
    });

    it('sem nenhuma ressalva, não há avisos', () => {
      expect(montarAvisosGastosEscola(comPontos([ponto(2022), ponto(2023)]))).toEqual([]);
    });

    it('lista vários anos com vírgula e "e"', () => {
      const semGasto = (ano: number) =>
        ponto(ano, { gastoMunicipal: null, disponibilidadeGasto: 'sem_linha', comparavel: false });
      const avisos = montarAvisosGastosEscola(
        comPontos([semGasto(2022), semGasto(2023), ponto(2024), semGasto(2025)]),
      );
      expect(avisos[1]).toContain('em 2022, 2023 e 2025:');
    });
  });

  it('descreve as três fontes da resposta', () => {
    expect(descreverFontesGastosEscola(REAL)).toEqual([
      'Despesa municipal: DCA/Siconfi, Anexo I-E · Conta 12.361 · Despesas liquidadas · Reais nominais (R$) · Carga de 12/12/2026',
      'Região imediata: IBGE, Divisão Regional do Brasil 2017, recorte do SIE',
      'Indicador escolar (Infraestrutura): Censo Escolar/INEP, perfis anuais e indicadores binários de presença',
    ]);
  });
});
