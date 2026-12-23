/**
 * Funções de tela da Análise por Escola em Gastos com Educação (FE24 #116, H3 #109, BE21 #115).
 * São puras e trabalham com os models (nunca com a resposta da API).
 *
 * Regra de leitura que vale para toda a tela: a despesa é do município e não é rateada entre as
 * escolas; os dois gráficos dividem o mesmo eixo de anos, mas a relação entre eles é descritiva.
 */
import { PlotlyFigure } from '../../../../../core/api/models/plotly-figure';
import {
  CORES,
  montarLayoutTemporal,
  montarLinhaTemporal,
} from '../../../mappers/comparacao-grafico.mapper';
import { CLASSIFICACOES_EDUCACAO } from '../../../models/gastos-educacao.models';
import {
  CONTAS_ESCOLA_GASTOS,
  CoberturaIndicadorModel,
  ComparacaoGastosEscolaModel,
  ContaEscolaGastos,
  INDICADORES_ESCOLA_GASTOS,
  IndicadorEscolaGastos,
  PontoGastosEscolaModel,
  ReferenciaParesGastosModel,
} from '../../../models/gastos-escola.models';
import {
  TEXTOS_ANALISE_TEMPORAL_GASTOS,
  escalaMoeda,
  formatarMoedaCompacta,
} from '../analise-temporal-page/analise-temporal-gastos';
import {
  formatarDataCarga,
  formatarMoeda,
  formatarPercentual,
  rotuloEstagio,
} from '../consulta-anual-page/consulta-anual-gastos';

/** `[2022, 2023, 2025]` → "2022, 2023 e 2025". */
export const listarAnos = (anos: readonly number[]): string =>
  anos.length <= 1 ? anos.join('') : `${anos.slice(0, -1).join(', ')} e ${anos.at(-1)}`;

export const TEXTOS_ANALISE_ESCOLA_GASTOS = {
  titulo: 'Gastos com Educação • Análise por Escola',
  subtitulo:
    'Compare a despesa do município com a média dos demais municípios da região e acompanhe, no mesmo período, um indicador da escola em relação às demais escolas municipais.',
  avisoMunicipal: {
    titulo: 'A despesa é do município',
    texto:
      'Os valores financeiros são despesas da prefeitura, não gastos da escola, e não foram divididos entre as escolas. Os dois gráficos mostram o mesmo período, mas a relação entre eles é descritiva e não demonstra causa e efeito.',
  },
  filtros: {
    grupoEscola: 'Escola',
    municipio: 'Município',
    municipioPlaceholder: 'Selecione um município',
    escola: 'Escola municipal',
    escolaPlaceholder: 'Selecione uma escola',
    escolaSemMunicipio: 'Escolha o município primeiro',
    escolaCarregando: 'Carregando as escolas…',
    escolaSemOpcoes: 'Nenhuma escola elegível no período',
    escolaErro: 'Não foi possível carregar as escolas',
    vinculoEm: (anos: readonly number[]) => `vínculo elegível em ${listarAnos(anos)}`,
    grupoPeriodo: 'Período',
    periodo: 'Intervalo de exercícios',
    periodoDica: 'Selecionar no mínimo 2 exercícios',
    grupoComparacao: 'Comparação',
    classificacao: 'Classificação financeira',
    indicador: 'Indicador escolar',
    dicaEscolas:
      'Escolas municipais com Ensino Fundamental em pelo menos um exercício do período (Censo Escolar).',
    erroEscolas: (mensagem: string) =>
      `Não foi possível carregar as escolas. ${mensagem} Troque o município ou o período para tentar de novo.`,
  },
  inicial: 'Selecione o município e a escola e clique em "Aplicar".',
  carregando: 'Carregando a comparação da escola…',
  tituloGraficoGasto: (classificacao: string) =>
    `Despesa municipal com ${classificacao} e média regional`,
  tituloGraficoIndicador: (indicador: string) =>
    `${indicador}: % de respostas positivas da escola e das demais escolas municipais`,
  serieRegional: (regiao: string) => `Média da região de ${regiao}`,
  serieEscola: 'Escola selecionada',
  serieRede: 'Média das demais escolas municipais',
  eixoIndicador: '% de respostas positivas',
  semGasto: (classificacao: string) =>
    `Não há despesa de ${classificacao} declarada pelo município nem média regional no período.`,
  semIndice: (indicador: string) =>
    `Não há percentual de ${indicador} da escola nem das demais escolas municipais no período.`,
  tituloTabela: 'Valores por exercício',
  colunas: {
    exercicio: 'Exercício',
    gasto: 'Despesa do município',
    regional: 'Média regional',
    indice: 'Indicador da escola',
    rede: 'Demais escolas',
  },
  semDadosGrafico: 'Sem dados para exibir.',
  legendaTabela: (escola: string, municipio: string) =>
    `${escola} · ${municipio} · despesa em reais nominais (R$) e indicador em % de respostas positivas`,
  semReferencia: 'Sem referência',
  semDados: 'Sem dados',
  zeroDeclarado: 'Zero declarado',
  comoInterpretar:
    'A média regional é a média simples da despesa dos demais municípios do SIE na mesma Região Geográfica Imediata do IBGE com valor declarado no exercício: zero declarado entra na média, ausência não. O indicador da escola é o percentual de respostas positivas entre os itens de presença com resposta válida (sim ou não) no Censo Escolar, com o mesmo peso para cada item; como o conjunto respondido pode mudar de um ano para outro, a tabela mostra quantos itens foram respondidos. Esse percentual não é o mesmo índice dos painéis por escola de Infraestrutura, Acessibilidade e Conectividade, que usam outra composição. A referência é a média das demais escolas municipais elegíveis do mesmo município, sem a escola selecionada. Os valores financeiros são despesas liquidadas em reais nominais, sem correção pela inflação.',
} as const;

export interface OpcaoFiltro<T> {
  label: string;
  value: T;
}

export const OPCOES_CONTA_ESCOLA: readonly OpcaoFiltro<ContaEscolaGastos>[] =
  CONTAS_ESCOLA_GASTOS.map((conta) => ({
    label: `${CLASSIFICACOES_EDUCACAO[conta]} · ${conta}`,
    value: conta,
  }));

export const OPCOES_INDICADOR_ESCOLA: readonly OpcaoFiltro<IndicadorEscolaGastos>[] = (
  Object.entries(INDICADORES_ESCOLA_GASTOS) as [IndicadorEscolaGastos, string][]
).map(([value, label]) => ({ label, value }));

/** Pares válidos sobre elegíveis, ex.: "3 de 3 municípios com dados". */
function descreverPares(
  ref: ReferenciaParesGastosModel,
  unidade: 'municípios' | 'escolas',
): string {
  const municipios = unidade === 'municípios';
  switch (ref.disponibilidade) {
    case 'disponivel':
      return `${ref.paresValidos} de ${ref.paresElegiveis ?? ref.paresValidos} ${unidade} com dados`;
    case 'sem_pares':
      return municipios
        ? 'Sem outro município do SIE na região'
        : 'Sem outra escola municipal elegível';
    case 'sem_pares_validos': {
      const n = ref.paresElegiveis ?? 0;
      if (n === 1)
        return municipios
          ? 'O único município da região não tem valor'
          : 'A única outra escola não tem valor';
      return municipios
        ? `Nenhum dos ${n} municípios da região tem valor`
        : `Nenhuma das ${n} escolas tem valor`;
    }
    case 'lacuna':
      return 'Cobertura desconhecida no ano';
  }
}

const anosDaConsulta = (c: ComparacaoGastosEscolaModel): number[] => c.pontos.map((p) => p.ano);

/** Ex.: "9 de 17 respostas positivas" ou, com itens sem resposta, "0 de 12 respostas positivas · 12 de 13 itens respondidos". */
export function descreverCobertura(c: CoberturaIndicadorModel): string {
  const base = `${c.positivos} de ${c.validos} respostas positivas`;
  return c.validos < c.total ? `${base} · ${c.validos} de ${c.total} itens respondidos` : base;
}

/**
 * Layout comum dos dois gráficos: mesmos anos e margens, para os pontos ficarem alinhados. A
 * legenda do Plotly (abaixo do eixo) identifica as duas linhas de cada gráfico.
 */
function layoutSincronizado(
  anos: readonly number[],
  eixoY: string,
  yaxis: Record<string, unknown>,
): Record<string, unknown> {
  const base = montarLayoutTemporal(anos, eixoY);
  return {
    ...base,
    separators: ',.',
    showlegend: true,
    margin: { l: 72, r: 24, t: 24, b: 96, pad: 0 },
    yaxis: { ...(base['yaxis'] as Record<string, unknown>), ...yaxis },
  };
}

/** Município × média regional, em reais. Sem nenhum valor nas duas linhas, não há figura. */
export function montarFiguraGastoEscola(
  c: ComparacaoGastosEscolaModel,
  comRotulos = true,
): PlotlyFigure | null {
  const anos = anosDaConsulta(c);
  const municipio = c.pontos.map((p) => p.gastoMunicipal);
  const regional = c.pontos.map((p) => p.referenciaRegional.media);
  const valores = [...municipio, ...regional].filter((v): v is number => v !== null);
  if (!valores.length) return null;

  const maximo = Math.max(...valores);
  const escala = escalaMoeda(maximo);
  const y = (lista: readonly (number | null)[]) =>
    lista.map((v) => (v === null ? null : v / escala.divisor));
  const rotulos = (lista: readonly (number | null)[]) =>
    lista.map((v) => (v === null ? '' : formatarMoedaCompacta(v, escala)));
  const nomeRegional = TEXTOS_ANALISE_ESCOLA_GASTOS.serieRegional(c.regiaoImediata);

  const linhaMunicipio = {
    ...montarLinhaTemporal(
      c.municipio.nome,
      anos,
      y(municipio),
      CORES.escola,
      c.pontos.map(
        (p) => `<b>${p.ano}</b><br>${c.municipio.nome}: ${formatarMoeda(p.gastoMunicipal)}`,
      ),
    ),
    text: rotulos(municipio),
    ...(comRotulos ? {} : { mode: 'lines+markers' }),
  };
  const linhaRegional = {
    ...montarLinhaTemporal(
      nomeRegional,
      anos,
      y(regional),
      CORES.municipio,
      c.pontos.map(
        (p) =>
          `<b>${p.ano}</b><br>${nomeRegional}: ${formatarMoeda(p.referenciaRegional.media)}<br>${descreverPares(p.referenciaRegional, 'municípios')}`,
      ),
      'bottom center',
    ),
    text: rotulos(regional),
    line: { color: CORES.municipio, width: 3, dash: 'dash' },
    ...(comRotulos ? {} : { mode: 'lines+markers' }),
  };

  return {
    data: [linhaMunicipio, linhaRegional],
    layout: layoutSincronizado(anos, escala.eixo, {
      title: { text: escala.eixo },
      rangemode: 'tozero',
      // Folga para os rótulos do ponto mais alto não serem cortados.
      range: [0, (maximo / escala.divisor) * 1.22 || 1],
      ticksuffix: '',
      dtick: undefined,
      zeroline: true,
      zerolinecolor: CORES.grade,
    }),
  };
}

/** Escola × demais escolas municipais, de 0% a 100%. Sem nenhum valor, não há figura. */
export function montarFiguraIndicadorEscola(
  c: ComparacaoGastosEscolaModel,
  comRotulos = true,
): PlotlyFigure | null {
  const anos = anosDaConsulta(c);
  const escola = c.pontos.map((p) => p.indiceEscola);
  const rede = c.pontos.map((p) => p.referenciaEscolas.media);
  if ([...escola, ...rede].every((v) => v === null)) return null;

  const t = TEXTOS_ANALISE_ESCOLA_GASTOS;
  const percentual = (v: number | null) => (v === null ? t.semDados : formatarPercentual(v));
  const semRotulos = comRotulos ? {} : { mode: 'lines+markers' };
  return {
    data: [
      {
        ...montarLinhaTemporal(
          t.serieEscola,
          anos,
          escola,
          CORES.escola,
          c.pontos.map((p) =>
            [
              `<b>${p.ano}</b>`,
              `${c.escola.nome}: ${percentual(p.indiceEscola)}`,
              ...(p.indiceEscola !== null && p.coberturaIndicador
                ? [descreverCobertura(p.coberturaIndicador)]
                : []),
            ].join('<br>'),
          ),
        ),
        ...semRotulos,
      },
      {
        ...montarLinhaTemporal(
          t.serieRede,
          anos,
          rede,
          CORES.municipio,
          c.pontos.map(
            (p) =>
              `<b>${p.ano}</b><br>${t.serieRede}: ${percentual(p.referenciaEscolas.media)}<br>${descreverPares(p.referenciaEscolas, 'escolas')}`,
          ),
          'bottom center',
        ),
        line: { color: CORES.municipio, width: 3, dash: 'dash' },
        ...semRotulos,
      },
    ],
    layout: layoutSincronizado(anos, t.eixoIndicador, {}),
  };
}

export interface LinhaGastosEscolaModel {
  ano: number;
  gasto: string;
  gastoObs: string | null;
  /** Sem despesa no ano (zero declarado não conta como ausência). */
  gastoAusente: boolean;
  regional: string;
  regionalObs: string;
  indice: string;
  indiceObs: string | null;
  indiceAusente: boolean;
  rede: string;
  redeObs: string | null;
  comparavel: boolean;
}

function observacaoGasto(p: PontoGastosEscolaModel): string | null {
  if (p.gastoMunicipal === 0) return TEXTOS_ANALISE_ESCOLA_GASTOS.zeroDeclarado;
  if (p.gastoMunicipal !== null) return null;
  const motivos = TEXTOS_ANALISE_TEMPORAL_GASTOS.motivosSemValor;
  return p.disponibilidadeGasto === 'declarado'
    ? motivos.sem_valor
    : motivos[p.disponibilidadeGasto];
}

function observacaoIndice(p: PontoGastosEscolaModel): string | null {
  if (p.situacaoEscola === 'sem_vinculo') return 'Sem vínculo elegível no ano';
  const cobertura = p.coberturaIndicador;
  if (p.indiceEscola !== null) return cobertura ? descreverCobertura(cobertura) : null;
  return cobertura?.validos === 0
    ? `Nenhum dos ${cobertura.total} itens teve resposta válida`
    : 'Sem informação no Censo Escolar';
}

/** Tabela ano a ano: a leitura acessível dos dois gráficos. */
export function montarLinhasGastosEscola(c: ComparacaoGastosEscolaModel): LinhaGastosEscolaModel[] {
  const t = TEXTOS_ANALISE_ESCOLA_GASTOS;
  return c.pontos.map((p) => ({
    ano: p.ano,
    gasto: formatarMoeda(p.gastoMunicipal),
    gastoObs: observacaoGasto(p),
    gastoAusente: p.gastoMunicipal === null,
    regional:
      p.referenciaRegional.media === null
        ? t.semReferencia
        : formatarMoeda(p.referenciaRegional.media),
    regionalObs: descreverPares(p.referenciaRegional, 'municípios'),
    indice: p.indiceEscola === null ? t.semDados : formatarPercentual(p.indiceEscola),
    indiceObs: observacaoIndice(p),
    indiceAusente: p.indiceEscola === null,
    rede:
      p.referenciaEscolas.media === null
        ? t.semReferencia
        : formatarPercentual(p.referenciaEscolas.media),
    redeObs:
      p.situacaoEscola === 'sem_vinculo' ? null : descreverPares(p.referenciaEscolas, 'escolas'),
    comparavel: p.comparavel,
  }));
}

const anosOnde = (
  c: ComparacaoGastosEscolaModel,
  condicao: (p: PontoGastosEscolaModel) => boolean,
): number[] => c.pontos.filter(condicao).map((p) => p.ano);

/** Avisos de cobertura e de limite da comparação, na ordem de exibição. */
export function montarAvisosGastosEscola(c: ComparacaoGastosEscolaModel): string[] {
  const avisos: string[] = [];
  const total = c.pontos.length;
  const comparaveis = anosOnde(c, (p) => p.comparavel).length;
  if (comparaveis === 0) {
    avisos.push(
      'Nenhum exercício do período tem, ao mesmo tempo, despesa municipal e indicador da escola.',
    );
  } else if (comparaveis === 1) {
    avisos.push(
      'Só um exercício tem despesa municipal e indicador da escola: com um único ano, a evolução não pode ser comparada.',
    );
  } else if (comparaveis < total) {
    avisos.push(
      `Despesa municipal e indicador da escola aparecem juntos em ${comparaveis} de ${total} exercícios.`,
    );
  }

  const semGasto = anosOnde(c, (p) => p.gastoMunicipal === null);
  if (semGasto.length) {
    avisos.push(
      `Sem despesa declarada de ${c.classificacao} em ${listarAnos(semGasto)}: a linha do município é interrompida e o ano não equivale a R$ 0,00.`,
    );
  }

  const regionais = c.pontos.map((p) => p.referenciaRegional.disponibilidade);
  if (regionais.length && regionais.every((d) => d === 'sem_pares')) {
    avisos.push(
      `A região imediata de ${c.regiaoImediata} não tem outro município no SIE, então não há média regional.`,
    );
  } else {
    const semRegional = anosOnde(c, (p) => p.referenciaRegional.media === null);
    if (semRegional.length) avisos.push(`Sem média regional em ${listarAnos(semRegional)}.`);
  }

  const semVinculo = anosOnde(c, (p) => p.situacaoEscola === 'sem_vinculo');
  if (semVinculo.length) {
    avisos.push(
      `A escola não tinha vínculo elegível em ${listarAnos(semVinculo)} (rede municipal com Ensino Fundamental).`,
    );
  }
  const semIndice = anosOnde(c, (p) => p.situacaoEscola === 'sem_dados');
  if (semIndice.length) {
    avisos.push(
      `Sem informação de ${c.rotuloIndicador} da escola no Censo Escolar em ${listarAnos(semIndice)}.`,
    );
  }
  const parcial = anosOnde(
    c,
    (p) =>
      p.indiceEscola !== null &&
      !!p.coberturaIndicador &&
      p.coberturaIndicador.validos < p.coberturaIndicador.total,
  );
  if (parcial.length) {
    avisos.push(
      `Em ${listarAnos(parcial)}, parte dos itens de ${c.rotuloIndicador} da escola ficou sem resposta válida: o percentual considera só os itens respondidos.`,
    );
  }
  const semRede = anosOnde(
    c,
    (p) => p.situacaoEscola !== 'sem_vinculo' && p.referenciaEscolas.media === null,
  );
  if (semRede.length) {
    avisos.push(`Sem outras escolas municipais com informação em ${listarAnos(semRede)}.`);
  }
  return avisos;
}

/** Fontes da despesa, da região e do indicador escolar, uma por linha. */
export function descreverFontesGastosEscola(c: ComparacaoGastosEscolaModel): string[] {
  const f = c.fonteFinanceira;
  const carga = formatarDataCarga(f.dataCarga);
  return [
    [
      `Despesa municipal: ${f.nome}, Anexo ${f.anexo}`,
      `Conta ${c.conta}`,
      rotuloEstagio(f.estagio),
      'Reais nominais (R$)',
      carga ? `Carga de ${carga}` : 'Data da carga não informada',
    ].join(' · '),
    `Região imediata: ${c.fonteTerritorial}`,
    `Indicador escolar (${c.rotuloIndicador}): ${c.fonteEscolar}`,
  ];
}
