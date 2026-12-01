/**
 * Funções de tela comuns à análise temporal (FE19) e à comparativa (FE20) da distorção
 * idade-série. São puras e trabalham com os models (nunca com a resposta da API).
 */
import { PlotlyFigure } from '../../../../core/api/models/plotly-figure';
import { AppRangeValue } from '../../../../shared/ui/range-slider/app-range-slider.types';
import { AbaAnaliseTemporal } from '../../components/abas-analise-temporal/abas-analise-temporal.component';
import {
  CartaoTaxasAnoModel,
  LinhaTaxaAnoModel,
} from '../../components/taxas-por-ano/taxas-por-ano.component';
import { montarLayoutTemporal, montarLinhaTemporal } from '../../mappers/comparacao-grafico.mapper';
import {
  ANOS_DISTORCAO_PADRAO,
  FonteDistorcaoModel,
  MetodologiaDistorcaoModel,
  PontoDistorcaoModel,
} from '../../models/distorcao-idade-serie.models';
import {
  PRECISAO_PADRAO_DISTORCAO,
  formatarTaxa,
  formatarTaxaOuEstado,
  taxaDisponivel,
} from '../../utils/distorcao-idade-serie';

/** Abas da distorção idade-série (REQ08 §2.2): Visão geral | Análise temporal | Análise comparativa. */
export const ABAS_DISTORCAO: readonly AbaAnaliseTemporal[] = [
  {
    rotulo: 'Visão geral',
    rota: '/indicadores/distorcao-idade-serie/visao-geral',
    icone: 'pi-th-large',
  },
  {
    rotulo: 'Análise temporal',
    rota: '/indicadores/distorcao-idade-serie/analise-temporal',
    icone: 'pi-chart-line',
  },
  {
    rotulo: 'Análise comparativa',
    rota: '/indicadores/distorcao-idade-serie/comparacao',
    icone: 'pi-clone',
  },
];

export const ROTULO_NAVEGACAO_DISTORCAO = 'Visões da distorção idade-série';

/** Paleta Okabe-Ito (segura para daltonismo), a mesma do protótipo FE11. */
export const CORES_SERIES_DISTORCAO = ['#0072b2', '#d55e00', '#009e73', '#cc79a7'] as const;

export const corDaSerie = (indice: number): string =>
  CORES_SERIES_DISTORCAO[indice % CORES_SERIES_DISTORCAO.length];

export const TEXTOS_DISTORCAO = {
  eixoY: 'Taxa de distorção',
  semTaxa: 'Sem taxa',
  definicaoPadrao:
    'Percentual de alunos com idade dois anos ou mais acima da recomendada para a série que cursam.',
  comoInterpretar: (definicao: string) =>
    `${definicao} "Não informado pelo INEP" e "Sem registro neste recorte" não equivalem a 0%. A variação é a diferença, em pontos percentuais (p.p.), entre a taxa do último e a do primeiro ano do período.`,
} as const;

/** Uma linha do gráfico: um indicador (FE19) ou um item comparado (FE20). */
export interface SerieGraficoDistorcao {
  nome: string;
  cor: string;
  pontos: readonly PontoDistorcaoModel[];
}

/**
 * Gráfico de linhas: anos em ordem, eixo de 0% a 100%, lacunas sem ligação (ano sem taxa
 * nunca vira zero). Com mais de duas linhas, os rótulos nos pontos saem para não encavalar;
 * os valores continuam no tooltip e em "Taxas por ano".
 */
export function montarFiguraDistorcao(
  series: readonly SerieGraficoDistorcao[],
  anos: readonly number[],
  recorte: string,
  casas = PRECISAO_PADRAO_DISTORCAO,
): PlotlyFigure {
  const comRotulos = series.length <= 2;
  return {
    data: series.map((serie, i) => {
      const tooltips = serie.pontos.map((p) =>
        [
          `<b>${serie.nome}</b>`,
          `Ano: ${p.ano}`,
          `Taxa: ${formatarTaxaOuEstado(p, casas)}`,
          recorte,
        ].join('<br>'),
      );
      const linha = montarLinhaTemporal(
        serie.nome,
        anos,
        serie.pontos.map((p) => (taxaDisponivel(p) ? p.valor : null)),
        serie.cor,
        tooltips,
        i % 2 === 0 ? 'top center' : 'bottom center',
      );
      return {
        ...linha,
        mode: comRotulos ? 'lines+markers+text' : 'lines+markers',
        text: serie.pontos.map((p) => (taxaDisponivel(p) ? formatarTaxa(p.valor, casas) : '')),
      };
    }),
    layout: montarLayoutTemporal(anos, TEXTOS_DISTORCAO.eixoY),
  };
}

/** "Taxas por ano": cada ano lista as taxas das linhas do gráfico, com a mesma cor. */
export function montarCartoesTaxasAno(
  anos: readonly number[],
  series: readonly SerieGraficoDistorcao[],
  casas = PRECISAO_PADRAO_DISTORCAO,
  detalhe?: (indiceSerie: number, ano: number) => string | undefined,
): CartaoTaxasAnoModel[] {
  return anos.map((ano) => {
    const linhas: LinhaTaxaAnoModel[] = series.map((serie, i) => {
      const ponto = serie.pontos.find((p) => p.ano === ano) ?? {
        ano,
        valor: null,
        estado: 'sem_registro' as const,
      };
      return {
        rotulo: serie.nome,
        valor: formatarTaxaOuEstado(ponto, casas),
        cor: serie.cor,
        disponivel: taxaDisponivel(ponto),
        detalhe: detalhe?.(i, ano),
      };
    });
    return { ano, linhas, variante: linhas.some((l) => l.disponivel) ? 'com_dados' : 'sem_dados' };
  });
}

/** Cartões por ano antes da consulta (ou em erro): só o ano e a orientação. */
export function montarCartoesTaxasAnoVazios(
  [inicio, fim]: AppRangeValue,
  mensagem: string | null,
): CartaoTaxasAnoModel[] {
  const cartoes: CartaoTaxasAnoModel[] = [];
  for (let ano = inicio; ano <= fim; ano++) {
    cartoes.push({
      ano,
      linhas: [],
      variante: 'inicial',
      mensagem: mensagem ?? TEXTOS_DISTORCAO.semTaxa,
    });
  }
  return cartoes;
}

/** Primeiro e último ano disponíveis (2022–2025 se a lista vier vazia). */
export function limitesDosAnos(anos: readonly number[]): AppRangeValue {
  const lista = anos.length > 0 ? anos : ANOS_DISTORCAO_PADRAO;
  return [lista[0], lista[lista.length - 1]];
}

/** "Regras metodológicas" (mesmo bloco da REQ07), com a fonte e os avisos da API. */
export function montarRegrasDistorcao(
  fonte: FonteDistorcaoModel | null,
  metodologia: MetodologiaDistorcaoModel | null,
): string[] {
  const anos = fonte?.anosReferencia ?? [];
  const periodo = anos.length ? ` (${anos[0]}–${anos[anos.length - 1]})` : '';
  const regras = [
    `Fonte: ${fonte?.nome ?? 'INEP — Taxas de Distorção Idade-Série'}${periodo}.`,
    'As taxas são as publicadas pela fonte, sem recálculo. "Total" e "Pública" são agregados oficiais, não médias das redes.',
    'Variação = taxa do último ano − taxa do primeiro ano do período, em pontos percentuais. Sem taxa em um desses anos, a variação não é calculada.',
    'A evolução da taxa não indica, sozinha, a causa da mudança nem melhora da aprendizagem.',
  ];
  if (metodologia && !metodologia.homologada) {
    regras.push(
      'Esta análise utiliza metodologia em caráter provisório e pendente de homologação.',
    );
  }
  return [...regras, ...(metodologia?.avisos ?? [])];
}
