/**
 * Funções de tela da evolução temporal comparada (FE26 #119, H4 #110). Reaproveitam o gráfico da
 * FE23 (#105): a mesma linha temporal, a escala em R$ e as lacunas sem ligação (`connectgaps:
 * false`). São puras e trabalham com os models.
 */
import { PlotlyFigure } from '../../../../../core/api/models/plotly-figure';
import {
  CORES,
  montarLayoutTemporal,
  montarLinhaTemporal,
} from '../../../mappers/comparacao-grafico.mapper';
import {
  MediaExploradorModel,
  MedidaExplorador,
  REFERENCIAS_EXPLORADOR,
  ReferenciaExplorador,
  SerieExploradorModel,
  ValorExploradorModel,
} from '../../../models/gastos-explorador.models';
import { escalaMoeda } from '../analise-temporal-page/analise-temporal-gastos';
import {
  CONTAS_COBERTURA_PARCIAL,
  TEXTOS_EXPLORADOR_GASTOS,
  descreverCoberturaReferencia,
  formatarValorExplorador,
  listarItens,
  motivoAusencia,
} from './explorador-gastos';

/** Mesma cor das barras do município comparado na tabela. */
export const COR_COMPARADO = '#7c3aed';

export const TEXTOS_EVOLUCAO_EXPLORADOR = {
  tituloSecao: 'Evolução temporal comparada',
  titulo: (classificacao: string, conta: string, medida: MedidaExplorador) =>
    `Evolução de ${classificacao} (${conta}) · ${medida === 'valor' ? 'R$ nominais' : '% do total da função 12'}`,
  /** Fica sob o título da tabela e descreve os botões das linhas. */
  instrucao:
    'Selecione uma linha para ver a evolução dela de 2022 a 2025 no gráfico abaixo da tabela.',
  dica: 'Selecione outra linha da tabela para trocar a classificação. Os municípios, a medida e a referência continuam os mesmos.',
  carregando: 'Carregando a evolução…',
  atualizada: (titulo: string) => `${titulo}: gráfico e valores por exercício atualizados.`,
  semValores: (classificacao: string) =>
    `Não há informação de ${classificacao} para os municípios e a referência de 2022 a 2025.`,
  naoSeAplica:
    'A função 12 é a base das participações. Escolha uma subfunção ou a medida em reais para ver a evolução.',
  anoTabela: 'Ano da tabela',
  tituloTabela: 'Valores por exercício',
  colunaAno: 'Exercício',
  unicoAno: (nome: string, ano: number) =>
    `${nome} tem valor só em ${ano}: a comparação ao longo do tempo fica limitada.`,
  semValorSerie: (nome: string, classificacao: string) =>
    `${nome} não tem informação de ${classificacao} de 2022 a 2025.`,
  lacunas: (nome: string, anos: readonly number[]) =>
    anos.length === 1
      ? `${nome}: sem informação em ${anos[0]}. A linha é interrompida nesse ano, que não equivale a zero.`
      : `${nome}: sem informação em ${listarItens(anos)}. A linha é interrompida nesses anos, que não equivalem a zero.`,
  /** Anos sem valor antes do primeiro ou depois do último com valor, como na FE23. */
  pontas: (nome: string, classificacao: string, anos: readonly number[]) =>
    `${nome}: sem informação de ${classificacao} em ${listarItens(anos)}.`,
} as const;

/** Nome da referência na legenda, com a região quando é a média regional. */
export function nomeReferencia(
  serie: SerieExploradorModel,
  referencia: ReferenciaExplorador,
): string {
  return referencia === 'regional'
    ? `${REFERENCIAS_EXPLORADOR.regional} (região de ${serie.regiao.nome})`
    : REFERENCIAS_EXPLORADOR.sie;
}

interface SerieDesenhada {
  nome: string;
  cor: string;
  /** Traço e marcador diferentes para as linhas não dependerem só da cor. */
  traco: 'solid' | 'dot' | 'dash';
  marcador: 'circle' | 'square' | 'diamond';
  valores: (number | null)[];
  tooltips: string[];
}

function descreverValor(v: ValorExploradorModel, medida: MedidaExplorador): string {
  if (v.valor !== null) return formatarValorExplorador(v.valor, medida);
  const motivo = motivoAusencia(v.disponibilidade);
  return motivo
    ? `${TEXTOS_EXPLORADOR_GASTOS.semInformacao} (${motivo})`
    : TEXTOS_EXPLORADOR_GASTOS.semInformacao;
}

function descreverMedia(m: MediaExploradorModel, medida: MedidaExplorador): string {
  const valor =
    m.valor !== null
      ? formatarValorExplorador(m.valor, medida)
      : TEXTOS_EXPLORADOR_GASTOS.semReferencia;
  return `${valor}<br>${descreverCoberturaReferencia(m)}`;
}

/** As três linhas do gráfico: os dois municípios e a referência escolhida. */
export function montarSeriesEvolucao(
  serie: SerieExploradorModel,
  referencia: ReferenciaExplorador,
): SerieDesenhada[] {
  const media = (p: SerieExploradorModel['pontos'][number]) =>
    referencia === 'regional' ? p.regional : p.sie;
  const nomeRef = nomeReferencia(serie, referencia);
  const unidade = serie.medida === 'valor' ? 'R$ nominais' : '% do total da função 12';
  const cabecalho = (ano: number) => `<b>${ano}</b> · ${serie.classificacao} · ${unidade}`;
  return [
    {
      nome: serie.principal.nome,
      cor: CORES.escola,
      traco: 'solid',
      marcador: 'circle',
      valores: serie.pontos.map((p) => p.principal.valor),
      tooltips: serie.pontos.map(
        (p) =>
          `${cabecalho(p.ano)}<br>${serie.principal.nome}: ${descreverValor(p.principal, serie.medida)}`,
      ),
    },
    {
      nome: serie.comparado.nome,
      cor: COR_COMPARADO,
      traco: 'dot',
      marcador: 'square',
      valores: serie.pontos.map((p) => p.comparado.valor),
      tooltips: serie.pontos.map(
        (p) =>
          `${cabecalho(p.ano)}<br>${serie.comparado.nome}: ${descreverValor(p.comparado, serie.medida)}`,
      ),
    },
    {
      nome: nomeRef,
      cor: CORES.municipio,
      traco: 'dash',
      marcador: 'diamond',
      valores: serie.pontos.map((p) => media(p).valor),
      tooltips: serie.pontos.map(
        (p) => `${cabecalho(p.ano)}<br>${nomeRef}: ${descreverMedia(media(p), serie.medida)}`,
      ),
    },
  ];
}

/**
 * Três linhas alinhadas pelos mesmos anos. `null` interrompe a linha e zero declarado é plotado
 * como zero. O ano da tabela fica marcado por uma linha vertical. Sem nenhum valor, não há
 * figura. Os valores exatos ficam no tooltip e na tabela abaixo do gráfico.
 */
export function montarFiguraEvolucaoExplorador(
  serie: SerieExploradorModel,
  referencia: ReferenciaExplorador,
  anoTabela: number | null,
): PlotlyFigure | null {
  const series = montarSeriesEvolucao(serie, referencia);
  const valores = series.flatMap((s) => s.valores).filter((v): v is number => v !== null);
  if (!valores.length) return null;

  const anos = serie.pontos.map((p) => p.ano);
  const maximo = Math.max(...valores);
  const escala = serie.medida === 'valor' ? escalaMoeda(maximo) : null;
  const eixo = escala ? escala.eixo : '% do total da função 12';
  const y = (lista: readonly (number | null)[]) =>
    lista.map((v) => (v === null ? null : escala ? v / escala.divisor : v));
  const topo = escala ? maximo / escala.divisor : maximo;

  const data = series.map((s) => ({
    ...montarLinhaTemporal(s.nome, anos, y(s.valores), s.cor, s.tooltips),
    mode: 'lines+markers',
    text: undefined,
    line: { color: s.cor, width: 3, dash: s.traco },
    marker: { color: s.cor, size: 9, symbol: s.marcador },
    // Um zero declarado fica sobre o eixo: sem isto, o Plotly cortaria metade do marcador.
    cliponaxis: false,
  }));

  const base = montarLayoutTemporal(anos, eixo);
  const marcaAno = anoTabela !== null && anos.includes(anoTabela);
  return {
    data,
    layout: {
      ...base,
      separators: ',.',
      showlegend: true,
      margin: { l: 72, r: 24, t: marcaAno ? 36 : 24, b: 96, pad: 0 },
      yaxis: {
        ...(base['yaxis'] as Record<string, unknown>),
        title: { text: eixo },
        rangemode: 'tozero',
        range: [0, topo * 1.15 || 1],
        ticksuffix: escala ? '' : '%',
        dtick: undefined,
        zeroline: true,
        zerolinecolor: CORES.grade,
      },
      ...(marcaAno
        ? {
            shapes: [
              {
                type: 'line',
                x0: anoTabela,
                x1: anoTabela,
                yref: 'paper',
                y0: 0,
                y1: 1,
                line: { color: '#8a9ab3', width: 1.5, dash: 'dot' },
              },
            ],
            annotations: [
              {
                x: anoTabela,
                y: 1,
                yref: 'paper',
                yanchor: 'bottom',
                text: TEXTOS_EVOLUCAO_EXPLORADOR.anoTabela,
                showarrow: false,
                font: { size: 11, color: CORES.texto },
              },
            ],
          }
        : {}),
    },
  };
}

export interface CelulaEvolucaoExplorador {
  rotulo: string;
  texto: string;
  observacao: string | null;
  ausente: boolean;
}

export interface LinhaEvolucaoExplorador {
  ano: number;
  /** O exercício que a tabela do explorador está mostrando. */
  anoTabela: boolean;
  celulas: CelulaEvolucaoExplorador[];
}

/** Leitura acessível do gráfico: um exercício por linha, com a mesma referência do gráfico. */
export function montarLinhasEvolucaoExplorador(
  serie: SerieExploradorModel,
  referencia: ReferenciaExplorador,
  anoTabela: number | null,
): LinhaEvolucaoExplorador[] {
  const t = TEXTOS_EXPLORADOR_GASTOS;
  const nomeRef = nomeReferencia(serie, referencia);
  const municipal = (v: ValorExploradorModel, rotulo: string): CelulaEvolucaoExplorador => ({
    rotulo,
    texto:
      v.valor !== null
        ? formatarValorExplorador(v.valor, serie.medida)
        : v.disponibilidade === 'nao_aplicavel'
          ? t.naoSeAplica
          : t.semInformacao,
    observacao: v.valor === 0 ? t.zeroDeclarado : motivoAusencia(v.disponibilidade),
    ausente: v.valor === null,
  });
  return serie.pontos.map((p) => {
    const media = referencia === 'regional' ? p.regional : p.sie;
    return {
      ano: p.ano,
      anoTabela: p.ano === anoTabela,
      celulas: [
        municipal(p.principal, serie.principal.nome),
        municipal(p.comparado, serie.comparado.nome),
        {
          rotulo: nomeRef,
          texto:
            media.valor !== null
              ? formatarValorExplorador(media.valor, serie.medida)
              : media.estado === 'nao_aplicavel'
                ? t.naoSeAplica
                : t.semReferencia,
          observacao: descreverCoberturaReferencia(media),
          ausente: media.valor === null,
        },
      ],
    };
  });
}

/** Função 12 na medida de participação: nenhuma linha tem valor por definição. */
export const evolucaoNaoSeAplica = (serie: SerieExploradorModel): boolean =>
  serie.pontos.every((p) => p.principal.disponibilidade === 'nao_aplicavel');

/** Por linha: série vazia, exercício único, lacunas internas e anos sem valor nas pontas. */
export function montarAvisosEvolucaoExplorador(
  serie: SerieExploradorModel,
  referencia: ReferenciaExplorador,
): string[] {
  if (evolucaoNaoSeAplica(serie)) return [];
  const t = TEXTOS_EVOLUCAO_EXPLORADOR;
  const anos = serie.pontos.map((p) => p.ano);
  const avisos: string[] = [];
  for (const s of montarSeriesEvolucao(serie, referencia)) {
    const comValor = anos.filter((_, i) => s.valores[i] !== null);
    if (comValor.length === 0) {
      avisos.push(t.semValorSerie(s.nome, serie.classificacao));
    } else if (comValor.length === 1) {
      avisos.push(t.unicoAno(s.nome, comValor[0]));
    } else {
      const [primeiro, ultimo] = [comValor[0], comValor[comValor.length - 1]];
      const semValor = anos.filter((_, i) => s.valores[i] === null);
      const lacunas = semValor.filter((ano) => ano > primeiro && ano < ultimo);
      const pontas = semValor.filter((ano) => ano < primeiro || ano > ultimo);
      if (lacunas.length) avisos.push(t.lacunas(s.nome, lacunas));
      if (pontas.length) avisos.push(t.pontas(s.nome, serie.classificacao, pontas));
    }
  }
  if (CONTAS_COBERTURA_PARCIAL.has(serie.conta)) {
    avisos.push(TEXTOS_EXPLORADOR_GASTOS.coberturaParcial);
  }
  return avisos;
}
