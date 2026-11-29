/** Funções de tela do FE19 (análise temporal da distorção idade-série). */
import { AppRangeValue } from '../../../../../shared/ui/range-slider/app-range-slider.types';
import { ItemResumoComparacaoModel } from '../../../mappers/comparacao-grafico.mapper';
import {
  CATALOGO_INDICADORES_DISTORCAO,
  DependenciaDistorcao,
  INDICADORES_DISTORCAO_PADRAO,
  IndicadorDistorcao,
  LIMITE_INDICADORES_DISTORCAO,
  LocalizacaoDistorcao,
  SerieIndicadorDistorcaoModel,
  infoIndicadorDistorcao,
} from '../../../models/distorcao-idade-serie.models';
import {
  PRECISAO_PADRAO_DISTORCAO,
  ROTULOS_ESTADO_TAXA,
  descreverVariacao,
  formatarTaxa,
  taxaDisponivel,
  tendenciaDaVariacao,
} from '../../../utils/distorcao-idade-serie';
import { TEXTOS_DISTORCAO } from '../distorcao-telas';

export const TEXTOS_ANALISE_TEMPORAL_DISTORCAO = {
  titulo: 'Distorção Idade-Série • Análise Temporal',
  subtitulo:
    'Acompanhe a evolução das taxas de distorção idade-série de um município ao longo dos anos.',
  tituloGrafico: 'Evolução da taxa de distorção idade-série',
  carregandoGrafico: 'Carregando as taxas do município selecionado.',
  inicial: 'Selecione um município para visualizar a evolução da distorção idade-série.',
  semRegistro:
    'A fonte não tem registro de distorção idade-série para este recorte. Experimente outra dependência administrativa ou localização.',
  semTaxas: 'Não há taxas publicadas para este recorte no período selecionado.',
  erroCatalogo: 'Não foi possível carregar os filtros da distorção idade-série.',
  resumo: {
    aviso: (inicio: number, fim: number) =>
      `Os cartões abaixo indicam a taxa de ${fim} e a variação desde ${inicio} (período selecionado: ${inicio} a ${fim}).`,
    selecione: 'Selecione um município',
    semTaxaNoAno: (estado: string, ano: number) => `${estado} em ${ano}`,
  },
  filtros: {
    grupoMunicipio: 'Filtro do município',
    grupoTempo: 'Controle de tempo',
    grupoEtapas: 'Seletor de etapas',
    municipio: 'Município',
    municipioPlaceholder: 'Selecione um município',
    dependencia: 'Dependência administrativa',
    localizacao: 'Localização',
    anos: 'Intervalo de anos',
    anosDica: 'Selecionar no mínimo 2 anos',
    indicadores: 'Etapas e séries',
    indicadoresDica: `Fundamental, anos iniciais, anos finais e Médio por padrão. Selecione de 1 a ${LIMITE_INDICADORES_DISTORCAO}.`,
    indicadoresResumo: (n: number, total: number) => `${n} de ${total} selecionados`,
    nenhumIndicador: 'Selecione no mínimo 1 etapa ou série.',
    indicadoresDemais: `Selecione no máximo ${LIMITE_INDICADORES_DISTORCAO} etapas ou séries.`,
  },
} as const;

/** Filtros do FE19; `anos` nulo = todo o período disponível. */
export interface FiltrosAnaliseTemporalDistorcao {
  municipio: number | null;
  dependencia: DependenciaDistorcao;
  localizacao: LocalizacaoDistorcao;
  anos: AppRangeValue | null;
  indicadores: readonly IndicadorDistorcao[];
}

export const FILTROS_ANALISE_TEMPORAL_DISTORCAO_PADRAO: FiltrosAnaliseTemporalDistorcao = {
  municipio: null,
  dependencia: 'Total',
  localizacao: 'Total',
  anos: null,
  indicadores: INDICADORES_DISTORCAO_PADRAO,
};

/** Mensagem de erro do seletor de etapas; vazio quando a seleção é válida. */
export function erroSelecaoIndicadores(indicadores: readonly IndicadorDistorcao[]): string {
  if (indicadores.length === 0) return TEXTOS_ANALISE_TEMPORAL_DISTORCAO.filtros.nenhumIndicador;
  if (indicadores.length > LIMITE_INDICADORES_DISTORCAO) {
    return TEXTOS_ANALISE_TEMPORAL_DISTORCAO.filtros.indicadoresDemais;
  }
  return '';
}

/** Resumo do cartão recolhido no celular, ex.: "Belém · Total · Urbana · 2022–2025 · 4 etapas". */
export function resumoFiltrosDistorcao(
  filtros: FiltrosAnaliseTemporalDistorcao,
  nomeMunicipio: string | null,
  limites: AppRangeValue,
): string {
  const [inicio, fim] = filtros.anos ?? limites;
  const n = filtros.indicadores.length;
  return [
    nomeMunicipio ?? TEXTOS_ANALISE_TEMPORAL_DISTORCAO.resumo.selecione,
    `${filtros.dependencia} · ${filtros.localizacao}`,
    `${inicio}–${fim}`,
    `${n} ${n === 1 ? 'etapa ou série' : 'etapas e séries'}`,
  ].join(' · ');
}

/** `sem_registro`: nenhum ponto existe na fonte; `sem_taxas`: há registro, mas sem taxa. */
export type ClassificacaoSerieDistorcao = 'com_taxas' | 'sem_taxas' | 'sem_registro';

export function classificarSeriesDistorcao(
  series: readonly SerieIndicadorDistorcaoModel[],
): ClassificacaoSerieDistorcao {
  const pontos = series.flatMap((s) => s.pontos);
  if (pontos.some(taxaDisponivel)) return 'com_taxas';
  if (pontos.every((p) => p.estado === 'sem_registro')) return 'sem_registro';
  return 'sem_taxas';
}

/**
 * Um cartão por indicador: a taxa do último ano do intervalo (mesmo que seja lacuna, como
 * na REQ07) e a variação desde o primeiro ano, com seta e cor.
 */
export function montarResumoDistorcao(
  series: readonly SerieIndicadorDistorcaoModel[],
  casas = PRECISAO_PADRAO_DISTORCAO,
): ItemResumoComparacaoModel[] {
  return series.map(({ indicador, variacao }) => {
    const titulo = `${indicador.rotuloCurto} · ${variacao.anoFinal}`;
    if (!taxaDisponivel(variacao.taxaFinal)) {
      const estado =
        ROTULOS_ESTADO_TAXA[
          variacao.taxaFinal.estado === 'sem_registro' ? 'sem_registro' : 'nao_informado'
        ];
      return {
        titulo,
        valor: TEXTOS_DISTORCAO.semTaxa,
        descricao: TEXTOS_ANALISE_TEMPORAL_DISTORCAO.resumo.semTaxaNoAno(estado, variacao.anoFinal),
        icone: 'pi-chart-line',
      };
    }
    return {
      titulo,
      valor: formatarTaxa(variacao.taxaFinal.valor, casas),
      descricao: descreverVariacao(variacao, casas),
      icone: 'pi-chart-line',
      tendencia:
        variacao.pontosPercentuais === null
          ? undefined
          : tendenciaDaVariacao(variacao.pontosPercentuais),
    };
  });
}

/** Cartões antes da consulta: um por indicador selecionado, sem valor. */
export function montarResumoDistorcaoVazio(
  indicadores: readonly IndicadorDistorcao[],
  descricao: string | undefined,
): ItemResumoComparacaoModel[] {
  return indicadores.map((chave) => ({
    titulo: infoIndicadorDistorcao(chave)?.rotuloCurto ?? chave,
    valor: '—',
    descricao,
    icone: 'pi-chart-line',
  }));
}

export const TOTAL_INDICADORES_DISTORCAO = CATALOGO_INDICADORES_DISTORCAO.length;
