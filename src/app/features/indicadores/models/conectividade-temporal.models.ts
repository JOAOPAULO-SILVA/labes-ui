/**
 * Models da análise temporal de conectividade (FE29, FE30) sobre a BE24. Cada métrica mantém o
 * tipo e a unidade da API: presença em % de escolas, categoria como distribuição e quantidade em
 * equipamentos. `null` é ausência de informação, nunca zero.
 */
import { RedeEnsinoModel } from './infraestrutura.models';

export type TipoMetricaConectividade = 'presenca' | 'categoria' | 'quantidade';

export interface MetricaConectividade {
  chave: string;
  label: string;
  tipo: TipoMetricaConectividade;
}

/** As 17 métricas da BE24, na ordem da API, com os rótulos do detalhe da escola. */
export const METRICAS_CONECTIVIDADE: readonly MetricaConectividade[] = [
  { chave: 'in_internet', label: 'Internet', tipo: 'presenca' },
  { chave: 'in_internet_alunos', label: 'Internet para alunos', tipo: 'presenca' },
  { chave: 'in_internet_administrativo', label: 'Internet administrativo', tipo: 'presenca' },
  { chave: 'in_internet_aprendizagem', label: 'Internet para aprendizagem', tipo: 'presenca' },
  { chave: 'in_internet_comunidade', label: 'Internet para a comunidade', tipo: 'presenca' },
  { chave: 'in_banda_larga', label: 'Banda larga', tipo: 'presenca' },
  {
    chave: 'in_acesso_internet_computador',
    label: 'Acesso à internet via computador',
    tipo: 'presenca',
  },
  {
    chave: 'in_aces_internet_disp_pessoais',
    label: 'Acesso à internet via dispositivos pessoais',
    tipo: 'presenca',
  },
  { chave: 'tp_rede_local', label: 'Tipo de rede local', tipo: 'categoria' },
  { chave: 'in_computador', label: 'Computador', tipo: 'presenca' },
  { chave: 'in_desktop_aluno', label: 'Desktop para alunos', tipo: 'presenca' },
  { chave: 'qt_desktop_aluno', label: 'Desktops para alunos (quantidade)', tipo: 'quantidade' },
  { chave: 'in_comp_portatil_aluno', label: 'Computador portátil para alunos', tipo: 'presenca' },
  {
    chave: 'qt_comp_portatil_aluno',
    label: 'Computadores portáteis para alunos (quantidade)',
    tipo: 'quantidade',
  },
  { chave: 'in_tablet_aluno', label: 'Tablet para alunos', tipo: 'presenca' },
  { chave: 'qt_tablet_aluno', label: 'Tablets para alunos (quantidade)', tipo: 'quantidade' },
  { chave: 'in_redes_sociais', label: 'Redes sociais', tipo: 'presenca' },
];

export const CHAVES_METRICAS_CONECTIVIDADE: readonly string[] = METRICAS_CONECTIVIDADE.map(
  (m) => m.chave,
);

export const METRICA_CONECTIVIDADE_POR_CHAVE: ReadonlyMap<string, MetricaConectividade> = new Map(
  METRICAS_CONECTIVIDADE.map((m) => [m.chave, m]),
);

/** Categorias de `tp_rede_local` (o código 9, "não informado", fica fora do denominador). */
export const CATEGORIAS_REDE_LOCAL: readonly { codigo: number; descricao: string }[] = [
  { codigo: 0, descricao: 'Sem rede local' },
  { codigo: 1, descricao: 'Rede local a cabo' },
  { codigo: 2, descricao: 'Rede local wireless' },
  { codigo: 3, descricao: 'Rede local a cabo e wireless' },
];

/** Recorte PIBID das duas rotas: `null` = todas as escolas. */
export type RecortePibidModel = boolean | null;

export interface RecorteConectividadeModel {
  rede_ensino: RedeEnsinoModel[];
  pibid: RecortePibidModel;
  ano_inicio: number;
  ano_fim: number;
  indicadores: string[];
}

export interface CategoriaConectividadeModel {
  codigo: number;
  descricao: string;
  quantidadeEscolas: number;
  percentual: number | null;
}

/** Agregado de uma métrica num conjunto de escolas (o município ou os pares da escola). */
export interface AgregadoMetricaConectividadeModel {
  tipo: TipoMetricaConectividade;
  unidade: string;
  regraCalculo: string;
  elegiveis: number;
  validas: number;
  semDados: number;
  cobertura: number | null;
  /** Presença. */
  presentes: number | null;
  percentual: number | null;
  /** Categoria. */
  categorias: CategoriaConectividadeModel[];
  /** Quantidade. */
  total: number | null;
  escolasComQuantidade: number | null;
  escolasComValorExtremo: number | null;
  mediaPorEscola: number | null;
}

export type SituacaoAnoConectividadeModel = 'com_dados' | 'sem_dados' | 'denominador_zero';

export interface PontoMunicipioConectividadeModel {
  ano: number;
  situacao: SituacaoAnoConectividadeModel;
  elegiveis: number;
  comInformacao: number;
  semDados: number;
  cobertura: number | null;
  metricas: Record<string, AgregadoMetricaConectividadeModel>;
}

export interface MetodologiaConectividadeModel {
  versao: string;
  homologada: boolean;
  avisos: string[];
}

export interface MunicipioConectividadeModel {
  municipio: { codigo: number; nome: string };
  recorte: RecorteConectividadeModel;
  metodologia: MetodologiaConectividadeModel;
  serie: PontoMunicipioConectividadeModel[];
}

/** Valor da escola-alvo numa métrica. */
export interface ValorEscolaConectividadeModel {
  tipo: TipoMetricaConectividade;
  valor: number | null;
  informacaoDisponivel: boolean;
  /** Categoria da escola ou rótulo do código "não informado". */
  descricao: string | null;
  /** Quantidade com o marcador 88888 (valor extremo). */
  extremo: boolean;
}

export interface ReferenciaMetricaConectividadeModel extends AgregadoMetricaConectividadeModel {
  /** Presença: 100 quando a escola tem o recurso, 0 quando não tem. */
  escolaPercentual: number | null;
  diferencaPontos: number | null;
  /** Quantidade: equipamentos da escola menos a média dos pares. */
  diferencaMedia: number | null;
}

export type SituacaoEscolaConectividadeModel =
  | 'disponivel'
  | 'escola_sem_dados'
  | 'sem_pares_validos'
  | 'sem_pares_municipio'
  | 'municipio_historico_indisponivel';

export interface PontoEscolaConectividadeModel {
  ano: number;
  situacao: SituacaoEscolaConectividadeModel;
  municipioReferencia: { codigo: number; nome: string } | null;
  pibidEscola: boolean | null;
  paresElegiveis: number;
  paresComInformacao: number;
  escola: Record<string, ValorEscolaConectividadeModel>;
  /** `null` sem pares ou sem vínculo com o município histórico. */
  referencia: Record<string, ReferenciaMetricaConectividadeModel> | null;
}

export interface ComparacaoEscolaConectividadeModel {
  escola: { codigo: number; nome: string };
  recorte: RecorteConectividadeModel;
  metodologia: MetodologiaConectividadeModel & { regraEscola: string };
  serie: PontoEscolaConectividadeModel[];
}
