/**
 * Distorção Idade-Série (sprint 6: REQ08, BE16, BE17, FE18, FE19, FE20).
 * Dimensões e valores são os do contrato publicado da BE16/BE17 (tipos gerados em `core/api`);
 * `ContratoDistorcaoConfere`, no mapper, quebra o build se os dois deixarem de bater.
 */

/** Dependência administrativa. `Total` e `Pública` são agregados oficiais do INEP. */
export type DependenciaDistorcao =
  | 'Total'
  | 'Pública'
  | 'Federal'
  | 'Estadual'
  | 'Municipal'
  | 'Privada';

export const DEPENDENCIAS_DISTORCAO: readonly DependenciaDistorcao[] = [
  'Total',
  'Pública',
  'Federal',
  'Estadual',
  'Municipal',
  'Privada',
];

export type LocalizacaoDistorcao = 'Total' | 'Urbana' | 'Rural';

export const LOCALIZACOES_DISTORCAO: readonly LocalizacaoDistorcao[] = ['Total', 'Urbana', 'Rural'];

export type EtapaDistorcao = 'fundamental' | 'medio';

/** `etapa`: total da etapa; `subetapa`: anos iniciais/finais; `serie`: ano ou série escolar. */
export type NivelIndicadorDistorcao = 'etapa' | 'subetapa' | 'serie';

/** As 17 medidas da planilha municipal do INEP, na ordem do catálogo. */
export const INDICADORES_DISTORCAO = [
  'fundamental_total',
  'fundamental_anos_iniciais',
  'fundamental_anos_finais',
  'fundamental_1_ano',
  'fundamental_2_ano',
  'fundamental_3_ano',
  'fundamental_4_ano',
  'fundamental_5_ano',
  'fundamental_6_ano',
  'fundamental_7_ano',
  'fundamental_8_ano',
  'fundamental_9_ano',
  'medio_total',
  'medio_1_serie',
  'medio_2_serie',
  'medio_3_serie',
  'medio_4_serie',
] as const;

export type IndicadorDistorcao = (typeof INDICADORES_DISTORCAO)[number];

export interface IndicadorDistorcaoInfo {
  chave: IndicadorDistorcao;
  /** Nome completo, ex.: "Ensino Fundamental — anos finais". */
  rotulo: string;
  /** Nome curto para cartões, legendas e tabelas, ex.: "Anos finais (EF)". */
  rotuloCurto: string;
  etapa: EtapaDistorcao;
  nivel: NivelIndicadorDistorcao;
}

const serieFundamental = (n: number): IndicadorDistorcaoInfo => ({
  chave: `fundamental_${n}_ano` as IndicadorDistorcao,
  rotulo: `Ensino Fundamental — ${n}º ano`,
  rotuloCurto: `${n}º ano (EF)`,
  etapa: 'fundamental',
  nivel: 'serie',
});

const serieMedio = (n: number): IndicadorDistorcaoInfo => ({
  chave: `medio_${n}_serie` as IndicadorDistorcao,
  rotulo: `Ensino Médio — ${n}ª série`,
  rotuloCurto: `${n}ª série (EM)`,
  etapa: 'medio',
  nivel: 'serie',
});

export const CATALOGO_INDICADORES_DISTORCAO: readonly IndicadorDistorcaoInfo[] = [
  {
    chave: 'fundamental_total',
    rotulo: 'Ensino Fundamental — total',
    rotuloCurto: 'Fundamental (total)',
    etapa: 'fundamental',
    nivel: 'etapa',
  },
  {
    chave: 'fundamental_anos_iniciais',
    rotulo: 'Ensino Fundamental — anos iniciais',
    rotuloCurto: 'Anos iniciais (EF)',
    etapa: 'fundamental',
    nivel: 'subetapa',
  },
  {
    chave: 'fundamental_anos_finais',
    rotulo: 'Ensino Fundamental — anos finais',
    rotuloCurto: 'Anos finais (EF)',
    etapa: 'fundamental',
    nivel: 'subetapa',
  },
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(serieFundamental),
  {
    chave: 'medio_total',
    rotulo: 'Ensino Médio — total',
    rotuloCurto: 'Médio (total)',
    etapa: 'medio',
    nivel: 'etapa',
  },
  ...[1, 2, 3, 4].map(serieMedio),
];

const INFO_POR_CHAVE = new Map(CATALOGO_INDICADORES_DISTORCAO.map((i) => [i.chave, i]));

export function infoIndicadorDistorcao(chave: string): IndicadorDistorcaoInfo | null {
  return INFO_POR_CHAVE.get(chave as IndicadorDistorcao) ?? null;
}

/** Indicadores da análise temporal quando o usuário não escolhe outros (proposta, REQ08). */
export const INDICADORES_DISTORCAO_PADRAO: readonly IndicadorDistorcao[] = [
  'fundamental_total',
  'fundamental_anos_iniciais',
  'fundamental_anos_finais',
  'medio_total',
];

/** Máximo de indicadores no gráfico da análise temporal (legibilidade e paleta). */
export const LIMITE_INDICADORES_DISTORCAO = 4;

/** Máximo de itens na análise comparativa (proposta, a confirmar na REQ08). */
export const LIMITE_ITENS_COMPARACAO_DISTORCAO = 3;

/** Período da fonte (2022–2025), usado se o catálogo não informar os anos. */
export const ANOS_DISTORCAO_PADRAO: readonly number[] = [2022, 2023, 2024, 2025];

/**
 * `disponivel`: há taxa publicada (0 é válido). `nao_informado`: o INEP publicou "--".
 * `sem_registro`: não existe registro para a combinação de município, ano, dependência e
 * localização. Os dois últimos nunca viram 0.
 */
export type EstadoTaxaDistorcao = 'disponivel' | 'nao_informado' | 'sem_registro';

export interface TaxaDistorcaoModel {
  /** Percentual de 0 a 100; `null` sempre que o estado não for `disponivel`. */
  valor: number | null;
  estado: EstadoTaxaDistorcao;
}

export interface PontoDistorcaoModel extends TaxaDistorcaoModel {
  ano: number;
}

export type MotivoVariacaoIndisponivel =
  | 'taxa_inicial_indisponivel'
  | 'taxa_final_indisponivel'
  | 'ambas_indisponiveis';

/** Variação entre os extremos do intervalo, em pontos percentuais. */
export interface VariacaoDistorcaoModel {
  anoInicial: number;
  anoFinal: number;
  taxaInicial: TaxaDistorcaoModel;
  taxaFinal: TaxaDistorcaoModel;
  /** `null` quando algum extremo não tem taxa. */
  pontosPercentuais: number | null;
  /** `null` quando a variação foi calculada. */
  motivo: MotivoVariacaoIndisponivel | null;
}

export interface MunicipioDistorcaoModel {
  codigo: number;
  nome: string;
}

export interface FonteDistorcaoModel {
  nome: string;
  url: string | null;
  anosReferencia: number[];
  /** Data da carga dos dados (RF38); `null` se a fonte não informar. */
  dataCarga: string | null;
}

export interface MetodologiaDistorcaoModel {
  versao: string;
  homologada: boolean;
  definicao: string;
  precisaoCasasDecimais: number;
  avisos: string[];
}

/** Recorte da análise temporal (BE17). */
export interface RecorteDistorcaoModel {
  anoInicio: number;
  anoFim: number;
  dependencia: DependenciaDistorcao;
  localizacao: LocalizacaoDistorcao;
  indicadores: readonly IndicadorDistorcao[];
}

export interface SerieIndicadorDistorcaoModel {
  indicador: IndicadorDistorcaoInfo;
  /** Um ponto por ano do intervalo, em ordem crescente. */
  pontos: PontoDistorcaoModel[];
  variacao: VariacaoDistorcaoModel;
}

export interface SerieTemporalDistorcaoModel {
  municipio: MunicipioDistorcaoModel;
  recorte: RecorteDistorcaoModel;
  anos: number[];
  series: SerieIndicadorDistorcaoModel[];
  fonte: FonteDistorcaoModel;
  metodologia: MetodologiaDistorcaoModel;
  /** Dados simulados (sem API); a tela precisa sinalizar. */
  ficticio: boolean;
}

export interface CatalogoDistorcaoModel {
  municipios: MunicipioDistorcaoModel[];
  anos: number[];
  dependencias: DependenciaDistorcao[];
  localizacoes: LocalizacaoDistorcao[];
  indicadores: IndicadorDistorcaoInfo[];
  fonte: FonteDistorcaoModel;
  ficticio: boolean;
}

/** Recorte da visão geral (BE16); `ano` nulo deixa a API usar o último exercício carregado. */
export interface RecorteVisaoGeralDistorcaoModel {
  ano: number | null;
  dependencia: DependenciaDistorcao;
  localizacao: LocalizacaoDistorcao;
}

/** Taxa de uma etapa ou série no ano de referência. */
export interface TaxaIndicadorDistorcaoModel extends TaxaDistorcaoModel {
  indicador: IndicadorDistorcaoInfo;
}

/** FE18: situação do município no ano, dependência e localização escolhidos. */
export interface VisaoGeralDistorcaoModel {
  municipio: MunicipioDistorcaoModel;
  ano: number;
  dependencia: DependenciaDistorcao;
  localizacao: LocalizacaoDistorcao;
  /** As 17 medidas, na ordem do catálogo; a que a API não devolver vem `sem_registro`. */
  taxas: TaxaIndicadorDistorcaoModel[];
  fonte: FonteDistorcaoModel;
  metodologia: MetodologiaDistorcaoModel;
  /** Dados simulados (BE16 indisponível no ambiente); a tela precisa sinalizar. */
  ficticio: boolean;
}

/** FE20: o que varia entre os itens comparados; o resto do recorte fica fixo. */
export type ModoComparacaoDistorcao = 'municipios' | 'dependencias' | 'localizacoes';

/** Um item comparado: um recorte completo de município, dependência e localização. */
export interface ItemComparacaoDistorcao {
  /** Ex.: `municipio:1501402`, `dependencia:Municipal`, `localizacao:Urbana`. */
  id: string;
  rotulo: string;
  coMunicipio: number;
  dependencia: DependenciaDistorcao;
  localizacao: LocalizacaoDistorcao;
}

export interface ConsultaComparacaoDistorcao {
  modo: ModoComparacaoDistorcao;
  itens: readonly ItemComparacaoDistorcao[];
  indicador: IndicadorDistorcao;
  anoInicio: number;
  anoFim: number;
}

export interface SerieComparacaoDistorcaoModel {
  item: ItemComparacaoDistorcao;
  municipio: MunicipioDistorcaoModel;
  pontos: PontoDistorcaoModel[];
  variacao: VariacaoDistorcaoModel;
}

export interface ComparacaoDistorcaoModel {
  modo: ModoComparacaoDistorcao;
  indicador: IndicadorDistorcaoInfo;
  anos: number[];
  series: SerieComparacaoDistorcaoModel[];
  fonte: FonteDistorcaoModel;
  metodologia: MetodologiaDistorcaoModel;
  ficticio: boolean;
}
