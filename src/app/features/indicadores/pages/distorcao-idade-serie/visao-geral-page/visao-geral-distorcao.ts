/** Funções de tela do FE18 (visão geral da distorção idade-série, REQ08 §1.4 e §2.4). */
import { PlotlyFigure } from '../../../../../core/api/models/plotly-figure';
import { ItemResumoComparacaoModel } from '../../../mappers/comparacao-grafico.mapper';
import {
  DependenciaDistorcao,
  EtapaDistorcao,
  FonteDistorcaoModel,
  INDICADORES_DISTORCAO_PADRAO,
  LocalizacaoDistorcao,
  TaxaIndicadorDistorcaoModel,
  VisaoGeralDistorcaoModel,
  infoIndicadorDistorcao,
} from '../../../models/distorcao-idade-serie.models';
import {
  PRECISAO_PADRAO_DISTORCAO,
  ROTULOS_ESTADO_TAXA,
  formatarTaxa,
  taxaDisponivel,
} from '../../../utils/distorcao-idade-serie';

export const TEXTOS_VISAO_GERAL_DISTORCAO = {
  titulo: 'Distorção Idade-Série • Visão Geral',
  subtitulo:
    'Consulte a taxa oficial de distorção idade-série por etapa, série escolar, rede e localização no recorte selecionado.',
  tituloGrafico: 'Taxa de distorção por etapa e série escolar',
  tituloTabela: 'Taxas por etapa e série escolar',
  carregandoGrafico: 'Carregando as taxas do município selecionado.',
  inicial: 'Selecione um município para visualizar a distorção idade-série.',
  semRegistro:
    'Não existem registros de distorção idade-série para a combinação de filtros aplicada.',
  semTaxas: 'O INEP não publicou taxas de distorção idade-série para este recorte.',
  erroCatalogo: 'Erro ao carregar os dados. A fonte de dados está indisponível.',
  semDados: 'Sem dados',
  eixoX: 'Taxa de distorção',
  taxaOficial: 'Taxa oficial do INEP',
  taxaSimulada: 'Valor simulado (prévia)',
  dicaGrafico: 'Passe o cursor sobre as barras do gráfico para ver a taxa e o recorte.',
  dicaGraficoToque: 'Toque nas barras do gráfico para ver a taxa e o recorte.',
  resumo: {
    selecione: 'Selecione um município',
    aviso: (ano: number, municipio: string, dependencia: string, localizacao: string) =>
      `Os cartões abaixo indicam as taxas de ${ano} em ${municipio} (dependência ${dependencia}, localização ${localizacao}).`,
  },
  filtros: {
    grupoMunicipio: 'Filtro do município',
    grupoTempo: 'Controle de tempo',
    municipio: 'Município',
    municipioPlaceholder: 'Selecione um município',
    dependencia: 'Dependência administrativa',
    localizacao: 'Localização',
    ano: 'Ano',
  },
} as const;

/** Filtros do FE18; `ano` nulo = último ano disponível. */
export interface FiltrosVisaoGeralDistorcao {
  municipio: number | null;
  dependencia: DependenciaDistorcao;
  localizacao: LocalizacaoDistorcao;
  ano: number | null;
}

export const FILTROS_VISAO_GERAL_DISTORCAO_PADRAO: FiltrosVisaoGeralDistorcao = {
  municipio: null,
  dependencia: 'Total',
  localizacao: 'Total',
  ano: null,
};

/** Resumo do cartão recolhido no celular (REQ08 §2.3): "Ananindeua · 2025 · Dependência Total · Localização Total". */
export function resumoFiltrosVisaoGeral(
  filtros: FiltrosVisaoGeralDistorcao,
  nomeMunicipio: string | null,
  ultimoAno: number,
): string {
  return [
    nomeMunicipio ?? TEXTOS_VISAO_GERAL_DISTORCAO.resumo.selecione,
    String(filtros.ano ?? ultimoAno),
    `Dependência ${filtros.dependencia}`,
    `Localização ${filtros.localizacao}`,
  ].join(' · ');
}

/** `sem_registro`: nenhuma medida existe na fonte; `sem_taxas`: há registro, mas sem taxa. */
export type ClassificacaoVisaoGeral = 'com_taxas' | 'sem_taxas' | 'sem_registro';

export function classificarVisaoGeral(
  taxas: readonly TaxaIndicadorDistorcaoModel[],
): ClassificacaoVisaoGeral {
  if (taxas.some(taxaDisponivel)) return 'com_taxas';
  if (taxas.every((t) => t.estado === 'sem_registro')) return 'sem_registro';
  return 'sem_taxas';
}

/** "Sem dados" e o motivo da ausência; nenhuma ausência vira 0%. */
function valorEDetalhe(
  taxa: TaxaIndicadorDistorcaoModel,
  casas: number,
): { valor: string; detalhe: string | null } {
  if (taxaDisponivel(taxa)) return { valor: formatarTaxa(taxa.valor, casas), detalhe: null };
  return {
    valor: TEXTOS_VISAO_GERAL_DISTORCAO.semDados,
    detalhe: ROTULOS_ESTADO_TAXA[taxa.estado === 'sem_registro' ? 'sem_registro' : 'nao_informado'],
  };
}

/** Os quatro cartões (REQ08 §2.4): Fundamental, anos iniciais, anos finais e Médio, no ano. */
export function montarCartoesVisaoGeral(
  visao: VisaoGeralDistorcaoModel,
  casas = PRECISAO_PADRAO_DISTORCAO,
): ItemResumoComparacaoModel[] {
  return INDICADORES_DISTORCAO_PADRAO.map((chave) => {
    const taxa = visao.taxas.find((t) => t.indicador.chave === chave)!;
    const { valor, detalhe } = valorEDetalhe(taxa, casas);
    return {
      titulo: `${taxa.indicador.rotuloCurto} · ${visao.ano}`,
      valor,
      descricao:
        detalhe ??
        (visao.ficticio
          ? TEXTOS_VISAO_GERAL_DISTORCAO.taxaSimulada
          : TEXTOS_VISAO_GERAL_DISTORCAO.taxaOficial),
      icone: 'pi-chart-bar',
    };
  });
}

/** Cartões antes da consulta (ou em erro): sem valor e com a orientação. */
export function montarCartoesVisaoGeralVazios(
  ano: number | null,
  descricao: string | undefined,
): ItemResumoComparacaoModel[] {
  return INDICADORES_DISTORCAO_PADRAO.map((chave) => {
    const rotulo = infoIndicadorDistorcao(chave)?.rotuloCurto ?? chave;
    return {
      titulo: ano === null ? rotulo : `${rotulo} · ${ano}`,
      valor: '—',
      descricao,
      icone: 'pi-chart-bar',
    };
  });
}

const NOMES_ETAPA: Readonly<Record<EtapaDistorcao, string>> = {
  fundamental: 'Ensino Fundamental',
  medio: 'Ensino Médio',
};

/** Totais da etapa com cor forte; séries com a mesma cor, mais clara. */
const CORES_ETAPA: Readonly<Record<EtapaDistorcao, { total: string; serie: string }>> = {
  fundamental: { total: '#0b5cd5', serie: '#8fb3ee' },
  medio: { total: '#c2410c', serie: '#f2a57a' },
};

/**
 * Barras horizontais das 17 medidas (totais das etapas e séries), na ordem do catálogo, com
 * eixo de 0% a 100%. Medida sem taxa não ganha barra: aparece "Sem dados" no lugar.
 */
export function montarFiguraVisaoGeral(
  visao: VisaoGeralDistorcaoModel,
  casas = PRECISAO_PADRAO_DISTORCAO,
): PlotlyFigure {
  const recorte = `${visao.municipio.nome} · ${visao.ano} · ${visao.dependencia} · ${visao.localizacao}`;
  const etapas: EtapaDistorcao[] = ['fundamental', 'medio'];

  const data = etapas.map((etapa) => {
    const taxas = visao.taxas.filter((t) => t.indicador.etapa === etapa);
    return {
      type: 'bar',
      orientation: 'h',
      name: NOMES_ETAPA[etapa],
      y: taxas.map((t) => t.indicador.rotuloCurto),
      x: taxas.map((t) => (taxaDisponivel(t) ? t.valor : null)),
      text: taxas.map((t) => (taxaDisponivel(t) ? formatarTaxa(t.valor, casas) : '')),
      textposition: 'outside',
      cliponaxis: false,
      marker: {
        color: taxas.map((t) =>
          t.indicador.nivel === 'serie' ? CORES_ETAPA[etapa].serie : CORES_ETAPA[etapa].total,
        ),
      },
      hovertext: taxas.map((t) =>
        [
          `<b>${t.indicador.rotulo}</b>`,
          `Ano: ${visao.ano}`,
          `Taxa: ${valorEDetalhe(t, casas).valor}`,
          recorte,
        ].join('<br>'),
      ),
      hoverinfo: 'text',
    };
  });

  const annotations = visao.taxas
    .filter((t) => !taxaDisponivel(t))
    .map((t) => ({
      x: 0,
      y: t.indicador.rotuloCurto,
      xref: 'x',
      yref: 'y',
      text: TEXTOS_VISAO_GERAL_DISTORCAO.semDados,
      showarrow: false,
      xanchor: 'left',
      xshift: 4,
      font: { size: 11, color: '#64748b' },
    }));

  return {
    data,
    layout: {
      autosize: true,
      paper_bgcolor: 'rgba(0,0,0,0)',
      plot_bgcolor: 'rgba(0,0,0,0)',
      font: { family: "Inter, 'Segoe UI', Roboto, Arial, sans-serif", color: '#17213d', size: 12 },
      margin: { l: 8, r: 24, t: 36, b: 56, pad: 4 },
      hovermode: 'closest',
      hoverlabel: { bgcolor: '#ffffff', bordercolor: '#cfdbea', font: { color: '#17213d' } },
      bargap: 0.28,
      showlegend: true,
      // Legenda acima das barras, para não encostar no título do eixo X.
      legend: { orientation: 'h', x: 0, xanchor: 'left', y: 1, yanchor: 'bottom' },
      xaxis: {
        title: { text: TEXTOS_VISAO_GERAL_DISTORCAO.eixoX },
        range: [0, 100],
        fixedrange: true,
        ticksuffix: '%',
        dtick: 20,
        gridcolor: '#e5ecf5',
        zeroline: false,
      },
      yaxis: {
        type: 'category',
        autorange: 'reversed',
        automargin: true,
        fixedrange: true,
        categoryorder: 'array',
        categoryarray: visao.taxas.map((t) => t.indicador.rotuloCurto),
      },
      annotations,
    },
  };
}

export interface LinhaTabelaVisaoGeral {
  rotulo: string;
  valor: string;
  /** Motivo da ausência ("Não informado pelo INEP"); `null` quando há taxa. */
  detalhe: string | null;
  /** Total da etapa ou anos iniciais/finais (linha em destaque). */
  destaque: boolean;
}

export interface GrupoTabelaVisaoGeral {
  etapa: string;
  linhas: LinhaTabelaVisaoGeral[];
}

/** Tabela com os valores do gráfico, agrupada por etapa. */
export function montarTabelaVisaoGeral(
  visao: VisaoGeralDistorcaoModel,
  casas = PRECISAO_PADRAO_DISTORCAO,
): GrupoTabelaVisaoGeral[] {
  return (['fundamental', 'medio'] as const).map((etapa) => ({
    etapa: NOMES_ETAPA[etapa],
    linhas: visao.taxas
      .filter((t) => t.indicador.etapa === etapa)
      .map((t) => ({
        rotulo: t.indicador.rotulo,
        ...valorEDetalhe(t, casas),
        destaque: t.indicador.nivel !== 'serie',
      })),
  }));
}

/** "AAAA-MM-DD" → "DD/MM/AAAA"; outro formato volta como veio. */
function formatarData(iso: string): string {
  const partes = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : iso;
}

/** Fonte e ano de referência, sempre visíveis (FE18): "Fonte: INEP … · Ano de referência: 2025 · …". */
export function descreverFonteVisaoGeral(fonte: FonteDistorcaoModel, ano: number): string {
  const partes = [`Fonte: ${fonte.nome}`, `Ano de referência: ${ano}`];
  if (fonte.dataCarga) partes.push(`Dados carregados em ${formatarData(fonte.dataCarga)}`);
  return partes.join(' · ');
}
