/**
 * Apresentação da análise temporal de conectividade (FE29, FE30): textos, gráficos e tabelas
 * sobre os models da BE24. Funções puras, testadas em `analise-temporal-conectividade.spec.ts`.
 *
 * A BE24 não calcula índice: cada métrica aparece na sua unidade (percentual de escolas para
 * presença, distribuição para o tipo de rede local, equipamentos para quantidades). Nada de
 * quantidade vira percentual, como pede o card.
 */
import { AbaAnaliseTemporal } from '../../components/abas-analise-temporal/abas-analise-temporal.component';
import {
  CORES,
  montarLayoutTemporal,
  montarLinhaTemporal,
} from '../../mappers/comparacao-grafico.mapper';
import { CartaoAnoMunicipioModel } from '../../mappers/visao-municipio.mapper';
import {
  AgregadoMetricaConectividadeModel,
  CATEGORIAS_REDE_LOCAL,
  METRICA_CONECTIVIDADE_POR_CHAVE,
  MetricaConectividade,
  PontoEscolaConectividadeModel,
  PontoMunicipioConectividadeModel,
  RecortePibidModel,
  ReferenciaMetricaConectividadeModel,
  ValorEscolaConectividadeModel,
} from '../../models/conectividade-temporal.models';
import type { PlotlyFigure } from '../../../../core/api/models/plotly-figure';
import { abasDaArea } from '../../utils/area-analise-temporal';

export const ABAS_CONECTIVIDADE: readonly AbaAnaliseTemporal[] = abasDaArea('conectividade');

const SEM_DADO = 'Sem dados';

export const TEXTOS_CONECTIVIDADE_TEMPORAL = {
  semDado: SEM_DADO,
  avisoFicticio:
    'Os valores desta análise são simulados. As consultas da BE24 (#123) já estão no labes-api, mas ainda não foram conferidas no ambiente publicado. A tela já segue o contrato delas: cada métrica na sua unidade, sem índice. Para conferir os estados da tela, há casos simulados: falha de consulta em Breves, nenhuma escola com tablet para alunos em Cametá (zero declarado), rede Federal sem escolas elegíveis, anos sem informação em parte das escolas e dos municípios e valor extremo (88888) de tablets em parte das escolas.',
  filtros: {
    pibid: 'PIBID',
    pibidDica: 'Recorte das escolas consideradas: todas, só as com PIBID ou só as sem PIBID.',
    metricas: 'Métricas de conectividade',
    metricasDica: 'Todas marcadas por padrão. Selecionar no mínimo 1 métrica.',
    metricasErro: 'Selecione no mínimo 1 métrica.',
    metricasResumo: (n: number, total: number) => `${n} de ${total} selecionadas`,
    metricaGrafico: 'Métrica do gráfico',
    anoTabela: 'Ano da tabela',
  },
  municipio: {
    titulo: 'Conectividade • Análise por Município',
    subtitulo:
      'Evolução de cada métrica de conectividade nas escolas de um município, ano a ano, no recorte de rede, PIBID e período escolhido.',
    inicial: 'Selecione um município e aplique os filtros para visualizar a evolução temporal.',
    semDados:
      'Não existem dados de conectividade suficientes para desenhar a evolução desta métrica no período selecionado.',
    tituloTabela: (ano: number) => `Métricas selecionadas em ${ano}`,
    regras: [
      'Presença (internet, banda larga, equipamentos): percentual de escolas com resposta "sim" entre as que responderam. Sem resposta fica fora do denominador.',
      'Tipo de rede local: distribuição das escolas entre as quatro categorias do Censo; "não informado" fica fora.',
      'Quantidades (desktops, portáteis e tablets para alunos): total e média de equipamentos por escola, nunca em percentual. O marcador 88888 do Censo é contado à parte e não entra na soma nem na média.',
      'A cobertura de cada métrica é a proporção de escolas elegíveis com resposta válida. Zero é resposta válida.',
      'Esta análise utiliza metodologia descritiva em caráter provisório e pendente de homologação.',
    ],
  },
  escola: {
    titulo: 'Conectividade • Análise por Escola',
    subtitulo:
      'Compare cada métrica de conectividade de uma escola com as demais escolas do mesmo município, ano a ano.',
    inicial: 'Selecione uma escola para visualizar a evolução temporal.',
    semDados:
      'Não existem dados de conectividade suficientes para comparar esta métrica no período selecionado.',
    dicaRede:
      'Ao escolher a escola, a referência passa a ser a rede dela. Limpe para comparar com todas as redes.',
    anosDica: 'Selecionar no mínimo 3 anos',
    tituloTabela: (ano: number) => `Escola e referência em ${ano}`,
    regras: [
      'A referência são as demais escolas elegíveis do município no ano (sem a escola selecionada), no recorte de rede e PIBID escolhido. A escola selecionada continua como alvo.',
      'O município de referência de cada ano é o do registro da escola no Censo daquele ano.',
      'Presença: a escola tem ou não o recurso; a referência é o percentual de escolas com o recurso. A diferença é dada em pontos percentuais.',
      'Tipo de rede local: a categoria da escola ao lado da distribuição das demais escolas.',
      'Quantidades: equipamentos da escola e média por escola da referência; a diferença é em equipamentos. O marcador 88888 não entra na média.',
      'Esta análise utiliza metodologia descritiva em caráter provisório e pendente de homologação.',
    ],
  },
} as const;

/** Opção do filtro PIBID; vazio (`null`) = com e sem PIBID. */
export type OpcaoPibid = 'com' | 'sem';

export const OPCOES_PIBID: readonly { label: string; value: OpcaoPibid }[] = [
  { label: 'Só escolas com PIBID', value: 'com' },
  { label: 'Só escolas sem PIBID', value: 'sem' },
];

export const pibidDaOpcao = (opcao: OpcaoPibid | null): RecortePibidModel =>
  opcao === null ? null : opcao === 'com';

const formatoNumero = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
const num = (v: number): string => formatoNumero.format(v);
const pct = (v: number | null): string => (v === null ? SEM_DADO : `${num(v)}%`);
const comSinal = (v: number): string => `${v > 0 ? '+' : v < 0 ? '−' : ''}${num(Math.abs(v))}`;
/** Singular de 0 (exclusive) até 2 (exclusive), como em "1,5 equipamento". */
const equipamentos = (v: number): string =>
  `${num(v)} ${v !== 0 && Math.abs(v) < 2 ? 'equipamento' : 'equipamentos'}`;
const escolas = (n: number): string => `${n} ${n === 1 ? 'escola' : 'escolas'}`;

export function metricaDe(chave: string): MetricaConectividade {
  return METRICA_CONECTIVIDADE_POR_CHAVE.get(chave) ?? { chave, label: chave, tipo: 'presenca' };
}

export function rotuloPibid(pibid: RecortePibidModel): string {
  return pibid === null ? 'Com e sem PIBID' : pibid ? 'Com PIBID' : 'Sem PIBID';
}

/** Categoria com mais escolas (empate: a de menor código). */
function categoriaMaisComum(agregado: AgregadoMetricaConectividadeModel) {
  return [...agregado.categorias].sort(
    (a, b) => b.quantidadeEscolas - a.quantidadeEscolas || a.codigo - b.codigo,
  )[0];
}

/** Resultado de uma métrica num conjunto de escolas, na unidade dela. */
export function formatarAgregado(agregado: AgregadoMetricaConectividadeModel | undefined): string {
  if (!agregado || agregado.validas === 0) return SEM_DADO;
  if (agregado.tipo === 'presenca') {
    return `${pct(agregado.percentual)} das escolas (${agregado.presentes ?? 0} de ${agregado.validas})`;
  }
  if (agregado.tipo === 'categoria') {
    const comum = categoriaMaisComum(agregado);
    return comum ? `Mais comum: ${comum.descricao} (${pct(comum.percentual)})` : SEM_DADO;
  }
  if (agregado.mediaPorEscola === null) {
    return agregado.escolasComValorExtremo
      ? `Só valores extremos (88888) em ${escolas(agregado.escolasComValorExtremo)}`
      : SEM_DADO;
  }
  return `Média de ${equipamentos(agregado.mediaPorEscola)} por escola (total de ${num(agregado.total ?? 0)})`;
}

/** Complemento do resultado: a distribuição completa ou os valores extremos. */
export function detalharAgregado(
  agregado: AgregadoMetricaConectividadeModel | undefined,
): string | null {
  if (!agregado || agregado.validas === 0) return null;
  if (agregado.tipo === 'categoria') {
    return agregado.categorias.map((c) => `${c.descricao}: ${pct(c.percentual)}`).join(' · ');
  }
  if (agregado.tipo === 'quantidade' && agregado.escolasComValorExtremo) {
    return `${escolas(agregado.escolasComValorExtremo)} com valor extremo (88888), fora da soma e da média`;
  }
  return null;
}

export function formatarCobertura(agregado: AgregadoMetricaConectividadeModel | undefined): string {
  if (!agregado) return SEM_DADO;
  if (agregado.elegiveis === 0) return 'Nenhuma escola elegível';
  return `${pct(agregado.cobertura)} (${agregado.validas} de ${escolas(agregado.elegiveis)})`;
}

export function formatarValorEscola(valor: ValorEscolaConectividadeModel | undefined): string {
  if (!valor || valor.valor === null) return SEM_DADO;
  if (!valor.informacaoDisponivel) return valor.descricao ?? 'Não informado';
  if (valor.tipo === 'presenca') return valor.valor === 1 ? 'Sim' : 'Não';
  if (valor.tipo === 'categoria') return valor.descricao ?? `Código ${valor.valor}`;
  return valor.extremo ? 'Valor extremo (88888)' : equipamentos(valor.valor);
}

/** Posição da escola em relação à referência, na unidade da métrica. */
export function formatarDiferenca(
  valor: ValorEscolaConectividadeModel | undefined,
  referencia: ReferenciaMetricaConectividadeModel | undefined,
): string {
  if (!valor || !referencia) return SEM_DADO;
  if (referencia.tipo === 'presenca') {
    return referencia.diferencaPontos === null
      ? SEM_DADO
      : `${comSinal(referencia.diferencaPontos)} p.p.`;
  }
  if (referencia.tipo === 'quantidade') {
    if (valor.extremo) return 'Não calculada (valor extremo)';
    return referencia.diferencaMedia === null
      ? SEM_DADO
      : `${comSinal(referencia.diferencaMedia)} em relação à média`;
  }
  const comum = categoriaMaisComum(referencia);
  if (!comum || !valor.informacaoDisponivel || valor.valor === null) return SEM_DADO;
  return comum.codigo === valor.valor
    ? 'Igual à categoria mais comum'
    : 'Diferente da categoria mais comum';
}

// ---------------------------------------------------------------- gráficos

const CORES_CATEGORIAS: Readonly<Record<number, string>> = {
  0: '#9aa9bd',
  1: '#f0a33a',
  2: CORES.escola,
  3: CORES.municipio,
};

/** Layout comum da infraestrutura com vírgula decimal (pt-BR) nos eixos e tooltips. */
function layoutBase(anos: readonly number[], eixoY: string): Record<string, unknown> {
  return { ...montarLayoutTemporal(anos, eixoY), separators: ',.' };
}

function layoutQuantidade(anos: readonly number[], eixoY: string): Record<string, unknown> {
  const layout = layoutBase(anos, eixoY);
  const yaxis = layout['yaxis'] as Record<string, unknown>;
  return {
    ...layout,
    yaxis: {
      ...yaxis,
      range: undefined,
      autorange: true,
      rangemode: 'tozero',
      ticksuffix: '',
      dtick: undefined,
    },
  };
}

function comRotulos(
  trace: Record<string, unknown>,
  y: readonly (number | null)[],
  formato: (v: number) => string,
) {
  return { ...trace, text: y.map((v) => (v === null ? '' : formato(v))) };
}

function barrasCategorias(
  anos: readonly number[],
  agregados: readonly (AgregadoMetricaConectividadeModel | undefined)[],
  sufixoNome = '',
): Record<string, unknown>[] {
  return CATEGORIAS_REDE_LOCAL.map((c) => {
    const valores = agregados.map((a) =>
      a && a.validas > 0
        ? (a.categorias.find((x) => x.codigo === c.codigo)?.percentual ?? 0)
        : null,
    );
    const quantidades = agregados.map(
      (a) => a?.categorias.find((x) => x.codigo === c.codigo)?.quantidadeEscolas ?? 0,
    );
    return {
      type: 'bar',
      // A largura padrão (0,8) passa da margem do eixo (±0,3) nos anos das pontas.
      width: 0.55,
      name: `${c.descricao}${sufixoNome}`,
      x: [...anos],
      y: valores,
      marker: { color: CORES_CATEGORIAS[c.codigo] },
      customdata: anos.map((ano, i) =>
        valores[i] === null
          ? `<b>${ano}</b><br>${c.descricao}: ${SEM_DADO}`
          : `<b>${ano}</b><br>${c.descricao}: ${pct(valores[i])} (${escolas(quantidades[i])})`,
      ),
      hovertemplate: '%{customdata}<extra></extra>',
    };
  });
}

function layoutCategorias(anos: readonly number[]): Record<string, unknown> {
  return {
    ...layoutBase(anos, 'Percentual das escolas com resposta válida'),
    barmode: 'stack',
  };
}

/** Gráfico de uma métrica na visão Município (FE30), no tipo dela. */
export function montarFiguraMunicipioConectividade(
  serie: readonly PontoMunicipioConectividadeModel[],
  chave: string,
): PlotlyFigure {
  const metrica = metricaDe(chave);
  const anos = serie.map((p) => p.ano);
  const agregados = serie.map((p) => p.metricas[chave]);

  if (metrica.tipo === 'categoria') {
    return { data: barrasCategorias(anos, agregados), layout: layoutCategorias(anos) };
  }
  const tooltips = serie.map((p, i) => {
    const a = agregados[i];
    const detalhe = detalharAgregado(a);
    return [
      `<b>${p.ano}</b>`,
      formatarAgregado(a),
      `Cobertura: ${formatarCobertura(a)}`,
      ...(detalhe ? [detalhe] : []),
    ].join('<br>');
  });
  if (metrica.tipo === 'presenca') {
    const y = agregados.map((a) => (a && a.validas > 0 ? a.percentual : null));
    return {
      data: [
        montarLinhaTemporal(
          `Escolas com ${metrica.label.toLowerCase()}`,
          anos,
          y,
          CORES.escola,
          tooltips,
        ),
      ],
      layout: layoutBase(anos, 'Percentual de escolas'),
    };
  }
  const y = agregados.map((a) => a?.mediaPorEscola ?? null);
  return {
    data: [
      comRotulos(
        montarLinhaTemporal('Média de equipamentos por escola', anos, y, CORES.escola, tooltips),
        y,
        num,
      ),
    ],
    layout: layoutQuantidade(anos, 'Equipamentos por escola (média)'),
  };
}

/** Gráfico de uma métrica na comparação da escola (FE29): escola × demais escolas. */
export function montarFiguraEscolaConectividade(
  serie: readonly PontoEscolaConectividadeModel[],
  chave: string,
): PlotlyFigure {
  const metrica = metricaDe(chave);
  const anos = serie.map((p) => p.ano);
  const valores = serie.map((p) => p.escola[chave]);
  const referencias = serie.map((p) => p.referencia?.[chave]);

  if (metrica.tipo === 'categoria') {
    return {
      data: barrasCategorias(anos, referencias, ' (demais escolas)'),
      layout: {
        ...layoutCategorias(anos),
        annotations: serie.map((p, i) => ({
          x: p.ano,
          y: 100,
          yshift: 14,
          showarrow: false,
          text: `Escola: ${formatarValorEscola(valores[i])}`,
          font: { size: 11, color: CORES.texto },
        })),
        margin: { l: 56, r: 18, t: 34, b: 96, pad: 0 },
      },
    };
  }
  const tooltips = serie.map((p, i) =>
    [
      `<b>${p.ano}</b>`,
      `Escola: ${formatarValorEscola(valores[i])}`,
      `Demais escolas: ${formatarAgregado(referencias[i])}`,
      `Diferença: ${formatarDiferenca(valores[i], referencias[i])}`,
    ].join('<br>'),
  );
  if (metrica.tipo === 'presenca') {
    const yEscola = valores.map((v) =>
      v && v.informacaoDisponivel && v.valor !== null ? v.valor * 100 : null,
    );
    const yRef = referencias.map((r) => (r && r.validas > 0 ? r.percentual : null));
    return {
      data: [
        {
          ...montarLinhaTemporal(
            'Escola selecionada',
            anos,
            yEscola,
            CORES.escola,
            tooltips,
            'bottom center',
          ),
          text: yEscola.map((v) => (v === null ? '' : v === 100 ? 'Sim' : 'Não')),
        },
        montarLinhaTemporal('Demais escolas do município', anos, yRef, CORES.municipio, tooltips),
      ],
      layout: layoutBase(anos, 'Percentual de escolas com o recurso'),
    };
  }
  const yEscola = valores.map((v) =>
    v && v.informacaoDisponivel && !v.extremo && v.valor !== null ? v.valor : null,
  );
  const yRef = referencias.map((r) => r?.mediaPorEscola ?? null);
  return {
    data: [
      comRotulos(
        montarLinhaTemporal(
          'Escola selecionada',
          anos,
          yEscola,
          CORES.escola,
          tooltips,
          'bottom center',
        ),
        yEscola,
        num,
      ),
      comRotulos(
        montarLinhaTemporal('Média das demais escolas', anos, yRef, CORES.municipio, tooltips),
        yRef,
        num,
      ),
    ],
    layout: layoutQuantidade(anos, 'Equipamentos'),
  };
}

/** A métrica tem algum valor para desenhar no período? */
export function temDadosMunicipio(
  serie: readonly PontoMunicipioConectividadeModel[],
  chave: string,
) {
  return serie.some((p) => (p.metricas[chave]?.validas ?? 0) > 0);
}

export function temDadosEscola(serie: readonly PontoEscolaConectividadeModel[], chave: string) {
  return serie.some(
    (p) => p.escola[chave]?.informacaoDisponivel || (p.referencia?.[chave]?.validas ?? 0) > 0,
  );
}

// ---------------------------------------------------------------- tabelas e cartões

export interface LinhaMunicipioConectividade {
  chave: string;
  metrica: string;
  resultado: string;
  detalhe: string | null;
  cobertura: string;
  semDados: boolean;
}

export function montarLinhasMunicipio(
  ponto: PontoMunicipioConectividadeModel | undefined,
  chaves: readonly string[],
): LinhaMunicipioConectividade[] {
  return chaves.map((chave) => {
    const agregado = ponto?.metricas[chave];
    return {
      chave,
      metrica: metricaDe(chave).label,
      resultado: formatarAgregado(agregado),
      detalhe: detalharAgregado(agregado),
      cobertura: formatarCobertura(agregado),
      semDados: !agregado || agregado.validas === 0,
    };
  });
}

export interface LinhaEscolaConectividade {
  chave: string;
  metrica: string;
  escola: string;
  referencia: string;
  diferenca: string;
  cobertura: string;
}

export function montarLinhasEscola(
  ponto: PontoEscolaConectividadeModel | undefined,
  chaves: readonly string[],
): LinhaEscolaConectividade[] {
  return chaves.map((chave) => {
    const valor = ponto?.escola[chave];
    const referencia = ponto?.referencia?.[chave];
    return {
      chave,
      metrica: metricaDe(chave).label,
      escola: formatarValorEscola(valor),
      referencia: referencia ? formatarAgregado(referencia) : SEM_DADO,
      diferenca: formatarDiferenca(valor, referencia),
      cobertura: referencia ? formatarCobertura(referencia) : SEM_DADO,
    };
  });
}

/** Cartões "Escolas elegíveis e cobertura por ano" (componente da infraestrutura). */
export function montarCartaoAnoConectividade(
  ponto: PontoMunicipioConectividadeModel,
): CartaoAnoMunicipioModel {
  if (ponto.situacao === 'denominador_zero') {
    return {
      ano: ponto.ano,
      valor: 'Não calculada',
      rotulo: 'Escolas com informação',
      linhas: ['0 escolas elegíveis', 'Denominador zero'],
      variante: 'denominador_zero',
    };
  }
  if (ponto.situacao === 'sem_dados') {
    return {
      ano: ponto.ano,
      valor: SEM_DADO,
      rotulo: 'Cobertura indisponível',
      linhas: [`${escolas(ponto.elegiveis)} elegíveis`, 'Nenhuma com informação válida'],
      variante: 'sem_dados',
    };
  }
  return {
    ano: ponto.ano,
    valor: pct(ponto.cobertura),
    rotulo: 'Escolas com informação',
    linhas: [
      `${escolas(ponto.elegiveis)} elegíveis`,
      `${ponto.comInformacao} com informação válida`,
      `${ponto.semDados} sem dados`,
    ],
    variante: 'com_dados',
  };
}

const ROTULO_CURTO_CATEGORIA: Readonly<Record<number, string>> = {
  0: 'Sem rede local',
  1: 'A cabo',
  2: 'Wireless',
  3: 'Cabo e wireless',
};

export interface ItemResumoConectividade {
  titulo: string;
  valor: string;
  descricao?: string;
  icone: string;
  selo?: boolean;
}

/**
 * Cartões da comparação da escola numa métrica: valor curto no destaque (cabe no cartão) e o
 * complemento na descrição, na unidade da métrica.
 */
export function montarResumoEscolaConectividade(
  ponto: PontoEscolaConectividadeModel | null,
  chave: string | null,
): ItemResumoConectividade[] {
  const v = chave ? ponto?.escola[chave] : undefined;
  const r = chave ? ponto?.referencia?.[chave] : undefined;
  const escola = resumoValorEscola(v);
  const referencia = resumoReferencia(r);
  const diferenca = resumoDiferenca(v, r);
  return [
    { titulo: 'Escola selecionada', icone: 'pi-building', ...escola },
    { titulo: 'Demais escolas do município', icone: 'pi-map-marker', ...referencia },
    { titulo: 'Diferença', icone: 'pi-arrows-v', selo: diferenca.valor !== SEM_DADO, ...diferenca },
    {
      titulo: 'Escolas de referência',
      valor: ponto ? String(ponto.paresElegiveis) : SEM_DADO,
      descricao: ponto ? `${ponto.paresComInformacao} com informação válida` : undefined,
      icone: 'pi-users',
    },
  ];
}

type Resumo = { valor: string; descricao?: string };

function resumoValorEscola(v: ValorEscolaConectividadeModel | undefined): Resumo {
  if (!v || v.valor === null) return { valor: SEM_DADO };
  if (!v.informacaoDisponivel) return { valor: v.descricao ?? 'Não informado' };
  if (v.tipo === 'presenca') return { valor: v.valor === 1 ? 'Sim' : 'Não' };
  if (v.tipo === 'categoria') {
    return {
      valor: ROTULO_CURTO_CATEGORIA[v.valor] ?? `Código ${v.valor}`,
      descricao: v.descricao ?? undefined,
    };
  }
  if (v.extremo) return { valor: '88888', descricao: 'Valor extremo, fora da média' };
  return {
    valor: num(v.valor),
    descricao: v.valor !== 0 && v.valor < 2 ? 'equipamento' : 'equipamentos',
  };
}

function resumoReferencia(r: ReferenciaMetricaConectividadeModel | undefined): Resumo {
  if (!r || r.validas === 0) return { valor: SEM_DADO };
  if (r.tipo === 'presenca') {
    return {
      valor: pct(r.percentual),
      descricao: `${r.presentes ?? 0} de ${r.validas} escolas com o recurso`,
    };
  }
  if (r.tipo === 'categoria') {
    const comum = categoriaMaisComum(r);
    return comum
      ? { valor: pct(comum.percentual), descricao: `${comum.descricao} é a mais comum` }
      : { valor: SEM_DADO };
  }
  if (r.mediaPorEscola === null) return { valor: SEM_DADO };
  return {
    valor: num(r.mediaPorEscola),
    descricao: `${r.mediaPorEscola !== 0 && r.mediaPorEscola < 2 ? 'equipamento' : 'equipamentos'} por escola (total de ${num(r.total ?? 0)})`,
  };
}

function resumoDiferenca(
  v: ValorEscolaConectividadeModel | undefined,
  r: ReferenciaMetricaConectividadeModel | undefined,
): Resumo {
  if (!v || !r) return { valor: SEM_DADO };
  if (r.tipo === 'presenca') {
    return { valor: r.diferencaPontos === null ? SEM_DADO : `${comSinal(r.diferencaPontos)} p.p.` };
  }
  if (r.tipo === 'quantidade') {
    if (v.extremo) return { valor: 'Não calculada', descricao: 'Valor extremo (88888)' };
    return r.diferencaMedia === null
      ? { valor: SEM_DADO }
      : { valor: comSinal(r.diferencaMedia), descricao: 'equipamentos em relação à média' };
  }
  const texto = formatarDiferenca(v, r);
  if (texto === SEM_DADO) return { valor: SEM_DADO };
  return {
    valor: texto.startsWith('Igual') ? 'Igual' : 'Diferente',
    descricao: 'da categoria mais comum',
  };
}

/** Texto de "Situação" de um ano na comparação da escola. */
export function descreverSituacaoEscola(
  ponto: PontoEscolaConectividadeModel | undefined,
): string | null {
  if (!ponto) return null;
  switch (ponto.situacao) {
    case 'escola_sem_dados':
      return `A escola não tem informação de conectividade no Censo de ${ponto.ano}.`;
    case 'sem_pares_municipio':
      return `Não há outras escolas elegíveis no município em ${ponto.ano} com o recorte escolhido.`;
    case 'sem_pares_validos':
      return `As demais escolas do município não têm informação válida em ${ponto.ano}.`;
    case 'municipio_historico_indisponivel':
      return `O Censo de ${ponto.ano} não traz o município da escola; não há referência neste ano.`;
    default:
      return null;
  }
}
