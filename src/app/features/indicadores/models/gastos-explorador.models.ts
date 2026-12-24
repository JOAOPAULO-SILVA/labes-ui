/**
 * Explorador de despesas educacionais (H4 #110, FE25 #118 e FE26 #119): models usados pela tela.
 * Não dependem do formato da API (BE22 em `gastos-explorador.contrato.ts`).
 */
import { FonteGastosModel, MunicipioGastosModel } from './gastos-educacao.models';

export type MedidaExplorador = 'valor' | 'participacao';
export type ReferenciaExplorador = 'regional' | 'sie';

export const MEDIDAS_EXPLORADOR: Readonly<Record<MedidaExplorador, string>> = {
  valor: 'Reais nominais (R$)',
  participacao: 'Participação no total de Educação (%)',
};

export const REFERENCIAS_EXPLORADOR: Readonly<Record<ReferenciaExplorador, string>> = {
  regional: 'Média regional',
  sie: 'Média do SIE',
};

/** Cobertura auditada da DCA (DAD13/DAD15). */
export const ANO_INICIO_EXPLORADOR = 2022;
export const ANO_FIM_EXPLORADOR = 2025;
export const ANOS_EXPLORADOR: readonly number[] = Array.from(
  { length: ANO_FIM_EXPLORADOR - ANO_INICIO_EXPLORADOR + 1 },
  (_, i) => ANO_INICIO_EXPLORADOR + i,
);

export const ehMedidaExplorador = (valor: unknown): valor is MedidaExplorador =>
  valor === 'valor' || valor === 'participacao';

export const ehReferenciaExplorador = (valor: unknown): valor is ReferenciaExplorador =>
  valor === 'regional' || valor === 'sie';

/**
 * Por que a célula tem (ou não) valor. Só `declarado` tem valor, inclusive zero; os demais
 * explicam a ausência, que nunca equivale a zero.
 */
export type DisponibilidadeExplorador =
  | 'declarado'
  | 'sem_linha'
  | 'sem_valor'
  | 'anexo_sem_linhas'
  | 'sem_registro'
  | 'estagio_indisponivel'
  | 'total_ausente'
  | 'total_nao_positivo'
  | 'nao_aplicavel';

export type EstadoReferenciaExplorador =
  | 'completa'
  | 'parcial'
  | 'par_unico_baixa_cobertura'
  | 'sem_pares_territoriais'
  | 'sem_pares_com_dados_validos'
  /** Média do SIE sem nenhum município com dado. */
  | 'sem_dados_validos'
  | 'nao_aplicavel';

/** A FE25 começa pelas despesas liquidadas; os outros estágios entram depois da validação. */
export const ESTAGIO_EXPLORADOR = 'liquidada';

export interface ValorExploradorModel {
  /** R$ nominais ou percentual de 0 a 100, conforme a medida; `null` é ausência. */
  valor: number | null;
  disponibilidade: DisponibilidadeExplorador;
}

export interface MediaExploradorModel {
  valor: number | null;
  estado: EstadoReferenciaExplorador;
  /** Municípios cujo valor entrou na média. */
  comDado: number;
  /** Tamanho do grupo de referência. */
  possiveis: number;
}

export interface CelulasExploradorModel {
  principal: ValorExploradorModel;
  comparado: ValorExploradorModel;
  regional: MediaExploradorModel;
  sie: MediaExploradorModel;
}

export interface LinhaExploradorModel extends CelulasExploradorModel {
  conta: string;
  nome: string;
  /** Conta agregadora (`'12'` nas subfunções) ou `null` na função. */
  contaPai: string | null;
}

export interface RegiaoExploradorModel {
  codigo: string;
  nome: string;
  /** Demais municípios do SIE na região do principal que entraram na média regional. */
  pares: MunicipioGastosModel[];
  /** Tamanho do grupo regional, inclusive os pares sem dado (denominador da BE22). */
  totalPares: number;
}

interface ContextoExploradorModel {
  medida: MedidaExplorador;
  principal: MunicipioGastosModel;
  comparado: MunicipioGastosModel;
  regiao: RegiaoExploradorModel;
  municipiosSie: number;
  fonte: FonteGastosModel;
  estagio: string;
  recorteContabil: string;
  ficticio: boolean;
}

export interface ExploradorGastosModel extends ContextoExploradorModel {
  ano: number;
  /** Função 12 seguida das subfunções. */
  linhas: LinhaExploradorModel[];
}

export interface PontoSerieExploradorModel extends CelulasExploradorModel {
  ano: number;
}

export interface SerieExploradorModel extends ContextoExploradorModel {
  conta: string;
  classificacao: string;
  /** Todos os anos do intervalo, em ordem crescente. */
  pontos: PontoSerieExploradorModel[];
}

export interface ConsultaExploradorModel {
  principal: number;
  comparado: number;
  ano: number;
  medida: MedidaExplorador;
}

export interface ConsultaSerieExploradorModel {
  principal: number;
  comparado: number;
  conta: string;
  medida: MedidaExplorador;
}
