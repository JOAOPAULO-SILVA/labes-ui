/** Funções de tela do FE20 (análise comparativa da distorção idade-série). */
import { AppRangeValue } from '../../../../../shared/ui/range-slider/app-range-slider.types';
import { ItemResumoComparacaoModel } from '../../../mappers/comparacao-grafico.mapper';
import {
  ComparacaoDistorcaoModel,
  DependenciaDistorcao,
  IndicadorDistorcao,
  ItemComparacaoDistorcao,
  LIMITE_ITENS_COMPARACAO_DISTORCAO,
  LocalizacaoDistorcao,
  ModoComparacaoDistorcao,
  MunicipioDistorcaoModel,
  PontoDistorcaoModel,
  infoIndicadorDistorcao,
} from '../../../models/distorcao-idade-serie.models';
import {
  PRECISAO_PADRAO_DISTORCAO,
  ROTULOS_ESTADO_TAXA,
  diferencaEmPontos,
  formatarPontosPercentuais,
  formatarTaxa,
  taxaDisponivel,
  tendenciaDaVariacao,
} from '../../../utils/distorcao-idade-serie';
import { TEXTOS_DISTORCAO } from '../distorcao-telas';

export const MODOS_COMPARACAO_DISTORCAO: readonly {
  modo: ModoComparacaoDistorcao;
  rotulo: string;
}[] = [
  { modo: 'municipios', rotulo: 'Município × Município' },
  { modo: 'dependencias', rotulo: 'Rede × Rede' },
  { modo: 'localizacoes', rotulo: 'Urbana × Rural' },
];

export const TEXTOS_COMPARACAO_DISTORCAO = {
  titulo: 'Distorção Idade-Série • Análise Comparativa',
  subtitulo:
    'Compare a taxa de distorção idade-série entre municípios, redes ou localizações, mantendo o restante do recorte fixo.',
  tituloGrafico: 'Evolução da taxa de distorção idade-série por item comparado',
  carregandoGrafico: 'Carregando as taxas dos itens comparados.',
  inicial: 'Escolha o que comparar e aplique os filtros para visualizar a comparação.',
  semRegistro: 'A fonte não tem registro de distorção idade-série para os itens deste recorte.',
  semTaxas: 'Não há taxas publicadas para os itens deste recorte no período selecionado.',
  erroCatalogo: 'Não foi possível carregar os filtros da distorção idade-série.',
  referencia: 'Referência da comparação',
  aviso: (inicio: number, fim: number) =>
    `Os cartões abaixo indicam a taxa de ${fim} de cada item e a diferença em relação ao primeiro (período selecionado: ${inicio} a ${fim}).`,
  filtros: {
    grupoModo: 'O que comparar',
    grupoRecorte: 'Recorte fixo',
    grupoTempo: 'Controle de tempo',
    municipios: 'Municípios comparados',
    municipio: 'Município',
    municipioPlaceholder: 'Selecione um município',
    dependencias: 'Redes comparadas',
    dependencia: 'Dependência administrativa',
    localizacao: 'Localização',
    indicador: 'Etapa ou série',
    anos: 'Intervalo de anos',
    anosDica: 'Selecionar no mínimo 2 anos',
    itensDica: `Selecione de 2 a ${LIMITE_ITENS_COMPARACAO_DISTORCAO}.`,
    poucosItens: 'Selecione no mínimo 2 itens para comparar.',
    muitosItens: `Selecione no máximo ${LIMITE_ITENS_COMPARACAO_DISTORCAO} itens.`,
    resumoItens: (n: number) => `${n} de ${LIMITE_ITENS_COMPARACAO_DISTORCAO} selecionados`,
    urbanaRural: 'Compara as localizações Urbana e Rural do município.',
  },
} as const;

export interface FiltrosComparacaoDistorcao {
  modo: ModoComparacaoDistorcao;
  /** Itens do modo Município × Município. */
  municipios: readonly number[];
  /** Município fixo dos modos Rede × Rede e Urbana × Rural. */
  municipio: number | null;
  /** Itens do modo Rede × Rede. */
  dependencias: readonly DependenciaDistorcao[];
  dependencia: DependenciaDistorcao;
  localizacao: LocalizacaoDistorcao;
  indicador: IndicadorDistorcao;
  anos: AppRangeValue | null;
}

export const FILTROS_COMPARACAO_DISTORCAO_PADRAO: FiltrosComparacaoDistorcao = {
  modo: 'municipios',
  municipios: [],
  municipio: null,
  dependencias: [],
  dependencia: 'Total',
  localizacao: 'Total',
  indicador: 'fundamental_total',
  anos: null,
};

/** Erro de seleção dos itens do modo atual; vazio se a comparação pode ser aplicada. */
export function erroItensComparacao(filtros: FiltrosComparacaoDistorcao): string {
  const t = TEXTOS_COMPARACAO_DISTORCAO.filtros;
  if (filtros.modo === 'localizacoes') return '';
  const n = filtros.modo === 'municipios' ? filtros.municipios.length : filtros.dependencias.length;
  if (n < 2) return t.poucosItens;
  if (n > LIMITE_ITENS_COMPARACAO_DISTORCAO) return t.muitosItens;
  return '';
}

export function comparacaoValida(filtros: FiltrosComparacaoDistorcao): boolean {
  if (erroItensComparacao(filtros) !== '') return false;
  return filtros.modo === 'municipios' || filtros.municipio !== null;
}

/** Os itens comparados; só o que o modo varia muda entre eles. */
export function montarItensComparacao(
  filtros: FiltrosComparacaoDistorcao,
  municipios: readonly MunicipioDistorcaoModel[],
): ItemComparacaoDistorcao[] {
  const nome = (codigo: number) =>
    municipios.find((m) => m.codigo === codigo)?.nome ?? String(codigo);
  if (filtros.modo === 'municipios') {
    return filtros.municipios.map((co) => ({
      id: `municipio:${co}`,
      rotulo: nome(co),
      coMunicipio: co,
      dependencia: filtros.dependencia,
      localizacao: filtros.localizacao,
    }));
  }
  const municipio = filtros.municipio ?? 0;
  if (filtros.modo === 'dependencias') {
    return filtros.dependencias.map((dependencia) => ({
      id: `dependencia:${dependencia}`,
      rotulo: dependencia,
      coMunicipio: municipio,
      dependencia,
      localizacao: filtros.localizacao,
    }));
  }
  return (['Urbana', 'Rural'] as const).map((localizacao) => ({
    id: `localizacao:${localizacao}`,
    rotulo: localizacao,
    coMunicipio: municipio,
    dependencia: filtros.dependencia,
    localizacao,
  }));
}

/** O que fica constante na comparação, ex.: "Total · Total · Anos finais (EF) · 2022–2025". */
export function descreverRecorteFixo(
  filtros: FiltrosComparacaoDistorcao,
  nomeMunicipio: string | null,
  [inicio, fim]: AppRangeValue,
): string {
  const indicador = infoIndicadorDistorcao(filtros.indicador)?.rotuloCurto ?? filtros.indicador;
  const partes =
    filtros.modo === 'municipios'
      ? [filtros.dependencia, filtros.localizacao]
      : filtros.modo === 'dependencias'
        ? [nomeMunicipio ?? 'Município não selecionado', filtros.localizacao]
        : [nomeMunicipio ?? 'Município não selecionado', filtros.dependencia];
  return [...partes, indicador, `${inicio}–${fim}`].join(' · ');
}

function pontoNoAno(pontos: readonly PontoDistorcaoModel[], ano: number): PontoDistorcaoModel {
  return pontos.find((p) => p.ano === ano) ?? { ano, valor: null, estado: 'sem_registro' };
}

/** Diferença item − referência num ano, só quando as duas taxas existem. */
export function diferencaNoAno(
  comparacao: ComparacaoDistorcaoModel,
  indiceItem: number,
  ano: number,
  casas = PRECISAO_PADRAO_DISTORCAO,
): number | null {
  const referencia = pontoNoAno(comparacao.series[0]?.pontos ?? [], ano);
  const item = pontoNoAno(comparacao.series[indiceItem]?.pontos ?? [], ano);
  if (!taxaDisponivel(referencia) || !taxaDisponivel(item)) return null;
  return diferencaEmPontos(item.valor, referencia.valor, casas);
}

/** Um cartão por item: taxa do último ano e a diferença em relação ao primeiro item. */
export function montarResumoComparacaoDistorcao(
  comparacao: ComparacaoDistorcaoModel,
  casas = PRECISAO_PADRAO_DISTORCAO,
): ItemResumoComparacaoModel[] {
  const anoFinal = comparacao.anos[comparacao.anos.length - 1];
  const referencia = comparacao.series[0]?.item.rotulo ?? '';
  return comparacao.series.map((serie, i) => {
    const ponto = pontoNoAno(serie.pontos, anoFinal);
    const titulo = `${serie.item.rotulo} · ${anoFinal}`;
    const valor = taxaDisponivel(ponto)
      ? formatarTaxa(ponto.valor, casas)
      : TEXTOS_DISTORCAO.semTaxa;
    if (!taxaDisponivel(ponto)) {
      const estado =
        ROTULOS_ESTADO_TAXA[ponto.estado === 'sem_registro' ? 'sem_registro' : 'nao_informado'];
      return { titulo, valor, descricao: `${estado} em ${anoFinal}`, icone: 'pi-chart-bar' };
    }
    if (i === 0) {
      return { titulo, valor, descricao: TEXTOS_COMPARACAO_DISTORCAO.referencia, icone: 'pi-flag' };
    }
    const diferenca = diferencaNoAno(comparacao, i, anoFinal, casas);
    return diferenca === null
      ? {
          titulo,
          valor,
          descricao: `Diferença indisponível: ${referencia} sem taxa em ${anoFinal}`,
          icone: 'pi-chart-bar',
        }
      : {
          titulo,
          valor,
          descricao: `${formatarPontosPercentuais(diferenca, casas)} em relação a ${referencia}`,
          icone: 'pi-chart-bar',
          tendencia: tendenciaDaVariacao(diferenca),
        };
  });
}
