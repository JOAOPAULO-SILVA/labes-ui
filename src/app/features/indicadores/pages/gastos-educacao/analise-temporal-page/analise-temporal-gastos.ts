/**
 * Funções de tela da série temporal dos gastos com Educação (FE23 #105, H2 #98). São puras e
 * trabalham com os models (nunca com a resposta da API).
 *
 * Os textos são provisórios: seguem os critérios da #98, da #105 e a auditoria da DAD13 (#103)
 * e devem ser trocados pelos da especificação da REQ10 (#102) quando ela sair.
 */
import { PlotlyFigure } from '../../../../../core/api/models/plotly-figure';
import {
  CORES,
  montarLayoutTemporal,
  montarLinhaTemporal,
} from '../../../mappers/comparacao-grafico.mapper';
import {
  CLASSIFICACOES_EDUCACAO,
  ContaEducacao,
  PontoSerieGastoModel,
  SerieGastosEducacaoModel,
} from '../../../models/gastos-educacao.models';
import {
  formatarDataCarga,
  formatarMoeda,
  formatarPercentual,
  rotuloEstagio,
} from '../consulta-anual-page/consulta-anual-gastos';

const listarAnos = (anos: readonly number[]): string =>
  anos.length <= 1 ? anos.join('') : `${anos.slice(0, -1).join(', ')} e ${anos.at(-1)}`;

export const TEXTOS_ANALISE_TEMPORAL_GASTOS = {
  titulo: 'Gastos com Educação • Análise temporal',
  subtitulo:
    'Acompanhe a despesa anual do município em Educação, no total ou por subfunção, e identifique aumentos, reduções e anos sem informação.',
  voltar: 'Voltar à consulta anual',
  filtros: {
    grupo: 'Localidade e classificação',
    municipio: 'Município',
    municipioPlaceholder: 'Selecione um município',
    classificacao: 'Classificação',
  },
  inicial: 'Selecione um município e clique em "Aplicar" para ver a evolução dos gastos.',
  carregando: 'Carregando a série do município…',
  semExercicios: 'Não há exercícios carregados para este município na DCA.',
  semValores: (classificacao: string) =>
    `Não há informação de ${classificacao} para este município em nenhum exercício carregado.`,
  exercicioUnico: (ano: number) =>
    `Só há informação de ${ano}. Com um único exercício não é possível comparar a evolução dos gastos.`,
  intervalo: (inicio: number, fim: number) =>
    inicio === fim
      ? `Exercício carregado para o município: ${inicio}.`
      : `Exercícios carregados para o município: ${inicio} a ${fim}.`,
  lacunas: (anos: readonly number[]) =>
    anos.length === 1
      ? `Sem informação em ${anos[0]}: a linha é interrompida nesse ano, que não equivale a R$ 0,00.`
      : `Sem informação em ${listarAnos(anos)}: a linha é interrompida nesses anos, que não equivalem a R$ 0,00.`,
  coberturaParcial:
    'Ensino Médio e Ensino Superior têm cobertura parcial na DCA: muitos municípios não declaram essas subfunções em todos os exercícios.',
  tituloGrafico: (classificacao: string) => `Evolução anual · ${classificacao}`,
  tituloTabela: 'Valores por exercício',
  legendaTabela: (classificacao: string, municipio: string) =>
    `${classificacao} · ${municipio} · Reais nominais (R$)`,
  /** Motivo da ausência na tabela, pela `disponibilidade` da BE20. */
  motivosSemValor: {
    sem_linha: 'Conta não declarada no exercício',
    sem_valor: 'Conta sem valor publicado',
    anexo_sem_linhas: 'Anexo I-E sem dados no exercício',
    lacuna: 'Sem registro na carga do exercício',
  },
  zeroTabela: 'Zero declarado',
  comoInterpretar:
    'Os valores são despesas liquidadas em reais nominais, sem correção pela inflação, por isso parte do crescimento entre exercícios pode refletir só a variação de preços. "Sem informação" indica conta não declarada naquele exercício: a linha do gráfico é interrompida e o ano não equivale a R$ 0,00. A variação compara cada exercício com o anterior da mesma classificação.',
} as const;

export interface OpcaoClassificacao {
  label: string;
  value: ContaEducacao;
}

/** As quatro classificações, com o código da conta da DCA. */
export const OPCOES_CLASSIFICACAO: readonly OpcaoClassificacao[] = (
  Object.entries(CLASSIFICACOES_EDUCACAO) as [ContaEducacao, string][]
).map(([conta, rotulo]) => ({ label: `${rotulo} · ${conta}`, value: conta }));

/** Subfunções que a DAD13 apontou com cobertura parcial em todos os exercícios. */
const CONTAS_COBERTURA_PARCIAL: ReadonlySet<ContaEducacao> = new Set(['12.362', '12.364']);

export type SituacaoSerieGastos = 'sem_exercicios' | 'sem_valores' | 'exercicio_unico' | 'serie';

export const pontosComValor = (serie: SerieGastosEducacaoModel): PontoSerieGastoModel[] =>
  serie.pontos.filter((p) => p.valor !== null);

export function classificarSerieGastos(serie: SerieGastosEducacaoModel): SituacaoSerieGastos {
  if (serie.pontos.length === 0) return 'sem_exercicios';
  const n = pontosComValor(serie).length;
  if (n === 0) return 'sem_valores';
  return n === 1 ? 'exercicio_unico' : 'serie';
}

/** Anos sem informação entre o primeiro e o último exercício com valor (interrompem a linha). */
export function anosComLacuna(serie: SerieGastosEducacaoModel): number[] {
  const comValor = pontosComValor(serie);
  if (comValor.length < 2) return [];
  const [primeiro, ultimo] = [comValor[0].ano, comValor[comValor.length - 1].ano];
  return serie.pontos
    .filter((p) => p.valor === null && p.ano > primeiro && p.ano < ultimo)
    .map((p) => p.ano);
}

/** Anos sem informação fora do trecho com valores (início ou fim da série). */
function anosSemInformacaoNasPontas(serie: SerieGastosEducacaoModel): number[] {
  const lacunas = new Set(anosComLacuna(serie));
  return serie.pontos.filter((p) => p.valor === null && !lacunas.has(p.ano)).map((p) => p.ano);
}

interface EscalaMoeda {
  divisor: number;
  /** Sufixo dos rótulos dos pontos, ex.: "mi". */
  sufixo: string;
  eixo: string;
}

/** O eixo Y fica em milhões, milhares ou reais, conforme o maior valor da série. */
export function escalaMoeda(maximo: number): EscalaMoeda {
  if (maximo >= 1_000_000) {
    return { divisor: 1_000_000, sufixo: 'mi', eixo: 'R$ milhões (nominais)' };
  }
  if (maximo >= 1_000) return { divisor: 1_000, sufixo: 'mil', eixo: 'R$ mil (nominais)' };
  return { divisor: 1, sufixo: '', eixo: 'R$ (nominais)' };
}

const COMPACTO = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

/** Rótulo curto do ponto no gráfico, ex.: "R$ 81,3 mi"; o valor exato fica no tooltip e na tabela. */
export function formatarMoedaCompacta(valor: number, escala: EscalaMoeda): string {
  if (valor === 0) return formatarMoeda(0);
  const numero = COMPACTO.format(valor / escala.divisor);
  return escala.sufixo ? `R$ ${numero} ${escala.sufixo}` : `R$ ${numero}`;
}

/**
 * Uma linha por classificação. `null` interrompe a linha (`connectgaps: false`) e zero declarado
 * é plotado como zero. Sem nenhum valor, não há figura. Sem rótulos (tela compacta), o valor
 * fica no tooltip e na tabela.
 */
export function montarFiguraGastos(
  serie: SerieGastosEducacaoModel,
  comRotulos = true,
): PlotlyFigure | null {
  const comValor = pontosComValor(serie);
  if (comValor.length === 0) return null;

  const escala = escalaMoeda(Math.max(...comValor.map((p) => p.valor ?? 0)));
  const anos = serie.pontos.map((p) => p.ano);
  const y = serie.pontos.map((p) => (p.valor === null ? null : p.valor / escala.divisor));
  const tooltips = serie.pontos.map(
    (p) => `<b>${p.ano}</b><br>${serie.classificacao}: ${formatarMoeda(p.valor)}`,
  );
  const linha = {
    ...montarLinhaTemporal(serie.classificacao, anos, y, CORES.escola, tooltips),
    text: serie.pontos.map((p) => (p.valor === null ? '' : formatarMoedaCompacta(p.valor, escala))),
    ...(comRotulos ? {} : { mode: 'lines+markers' }),
  };

  const layout = montarLayoutTemporal(anos, escala.eixo);
  return {
    data: [linha],
    layout: {
      ...layout,
      separators: ',.',
      showlegend: false,
      margin: { l: 64, r: 18, t: 24, b: 56, pad: 0 },
      yaxis: {
        title: { text: escala.eixo },
        rangemode: 'tozero',
        // Folga para o rótulo do ponto mais alto não ser cortado.
        range: [0, (Math.max(...comValor.map((p) => p.valor ?? 0)) / escala.divisor) * 1.18 || 1],
        fixedrange: true,
        gridcolor: CORES.grade,
        zeroline: true,
        zerolinecolor: CORES.grade,
      },
    },
  };
}

export interface LinhaSerieGastosModel {
  ano: number;
  valor: string;
  semValor: boolean;
  /** Variação sobre o exercício anterior, ou "—" quando não há base de comparação. */
  variacao: string;
  observacao: string | null;
}

function variacaoAnual(atual: number | null, anterior: number | null | undefined): string {
  if (atual === null || anterior === null || anterior === undefined || anterior <= 0) return '—';
  const pct = ((atual - anterior) / anterior) * 100;
  const sinal = pct > 0 ? '+' : '';
  return `${sinal}${formatarPercentual(pct)}`;
}

/** Tabela ano a ano, em ordem crescente: a leitura acessível dos valores do gráfico. */
export function montarLinhasSerieGastos(serie: SerieGastosEducacaoModel): LinhaSerieGastosModel[] {
  const t = TEXTOS_ANALISE_TEMPORAL_GASTOS;
  const observacao = (p: PontoSerieGastoModel): string | null => {
    if (p.valor === null) {
      return p.disponibilidade === 'declarado'
        ? t.motivosSemValor.sem_valor
        : t.motivosSemValor[p.disponibilidade];
    }
    return p.valor === 0 ? t.zeroTabela : null;
  };
  return serie.pontos.map((p, i) => ({
    ano: p.ano,
    valor: formatarMoeda(p.valor),
    semValor: p.valor === null,
    variacao: variacaoAnual(p.valor, i > 0 ? serie.pontos[i - 1].valor : undefined),
    observacao: observacao(p),
  }));
}

/** Avisos de cobertura e de limitação da comparação, na ordem de exibição. */
export function montarAvisosCobertura(serie: SerieGastosEducacaoModel): string[] {
  const t = TEXTOS_ANALISE_TEMPORAL_GASTOS;
  const situacao = classificarSerieGastos(serie);
  if (situacao === 'sem_exercicios') return [];

  const avisos: string[] = [];
  if (serie.cobertura) avisos.push(t.intervalo(serie.cobertura.anoInicio, serie.cobertura.anoFim));
  if (situacao === 'exercicio_unico') avisos.push(t.exercicioUnico(pontosComValor(serie)[0].ano));

  const lacunas = anosComLacuna(serie);
  if (lacunas.length) avisos.push(t.lacunas(lacunas));
  if (situacao !== 'sem_valores') {
    const pontas = anosSemInformacaoNasPontas(serie);
    if (pontas.length) {
      avisos.push(`Sem informação de ${serie.classificacao} em ${listarAnos(pontas)}.`);
    }
  }
  if (CONTAS_COBERTURA_PARCIAL.has(serie.conta)) avisos.push(t.coberturaParcial);
  return avisos;
}

export function descreverFonteSerie(serie: SerieGastosEducacaoModel): string {
  const carga = formatarDataCarga(serie.fonte.dataCarga);
  return [
    `Fonte: ${serie.fonte.nome}, Anexo ${serie.fonte.anexo}`,
    `Conta ${serie.conta}`,
    rotuloEstagio(serie.estagio),
    'Valores em reais nominais (R$)',
    carga ? `Carga de ${carga}` : 'Data da carga não informada',
  ].join(' · ');
}
