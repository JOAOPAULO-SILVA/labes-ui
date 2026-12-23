/**
 * Gastos com Educação, Análise por Escola (H3 #109, FE24 #116, BE21 #115): models usados pela
 * tela. A despesa é sempre municipal; a escola entra só como contexto educacional.
 */
import {
  DisponibilidadeSerieGasto,
  FonteGastosModel,
  MunicipioGastosModel,
} from './gastos-educacao.models';

/** Painel do indicador escolar aceito pela BE21. */
export type IndicadorEscolaGastos = 'infraestrutura' | 'acessibilidade' | 'conectividade';

export const INDICADORES_ESCOLA_GASTOS: Readonly<Record<IndicadorEscolaGastos, string>> = {
  infraestrutura: 'Infraestrutura',
  acessibilidade: 'Acessibilidade',
  conectividade: 'Conectividade',
};

/** A BE21 compara só o total da função 12 e o Ensino Fundamental (a oferta das escolas elegíveis). */
export type ContaEscolaGastos = '12' | '12.361';

export const CONTAS_ESCOLA_GASTOS: readonly ContaEscolaGastos[] = ['12', '12.361'];

/** Exercícios aceitos pela BE21 (auditoria DAD13 e vínculos da DAD14). */
export const ANO_INICIO_GASTOS_ESCOLA = 2022;
export const ANO_FIM_GASTOS_ESCOLA = 2025;

export const ehIndicadorEscolaGastos = (valor: unknown): valor is IndicadorEscolaGastos =>
  typeof valor === 'string' && valor in INDICADORES_ESCOLA_GASTOS;

export const ehContaEscolaGastos = (valor: unknown): valor is ContaEscolaGastos =>
  typeof valor === 'string' && (CONTAS_ESCOLA_GASTOS as readonly string[]).includes(valor);

export interface ParametrosGastosEscolaModel {
  coEntidade: number;
  anoInicio: number;
  anoFim: number;
  conta: ContaEscolaGastos;
  indicador: IndicadorEscolaGastos;
}

/** Escola do seletor: rede municipal com Ensino Fundamental em pelo menos um ano do período. */
export interface EscolaGastosModel {
  codigo: number;
  nome: string;
  codigoMunicipio: number;
  /** Exercícios do período com vínculo elegível, em ordem crescente. */
  anosElegiveis: number[];
}

/**
 * Respostas que formam o indicador da escola no ano: `positivos` (valor 1) sobre `validos`
 * (0 ou 1), entre `total` itens previstos. O conjunto respondido pode mudar de um ano para outro.
 */
export interface CoberturaIndicadorModel {
  positivos: number;
  validos: number;
  total: number;
}

/**
 * Estado de uma referência (média dos pares):
 * - `disponivel`: há pelo menos um par com valor válido;
 * - `sem_pares`: não há outras unidades no grupo (região ou rede no município);
 * - `sem_pares_validos`: há pares, mas nenhum com valor válido;
 * - `lacuna`: cobertura desconhecida no ano (inclui escola sem vínculo no ano).
 */
export type DisponibilidadeReferenciaGastos =
  | 'disponivel'
  | 'sem_pares'
  | 'sem_pares_validos'
  | 'lacuna';

export interface ReferenciaParesGastosModel {
  /** Média simples dos pares com valor válido; `null` fora de `disponivel`. */
  media: number | null;
  unidade: 'BRL' | '%';
  disponibilidade: DisponibilidadeReferenciaGastos;
  paresValidos: number;
  /** Pares do grupo, com ou sem valor; `null` quando a cobertura é desconhecida. */
  paresElegiveis: number | null;
}

/** Situação da escola no ano: com índice, vinculada sem índice ou sem vínculo elegível. */
export type SituacaoEscolaGastos = 'disponivel' | 'sem_dados' | 'sem_vinculo';

export interface PontoGastosEscolaModel {
  ano: number;
  /** Despesa municipal em reais nominais; `0` é zero declarado e `null` é ausência. */
  gastoMunicipal: number | null;
  disponibilidadeGasto: DisponibilidadeSerieGasto;
  referenciaRegional: ReferenciaParesGastosModel;
  /** Códigos IBGE dos municípios que entraram na média regional do ano. */
  municipiosComDados: number[];
  /** Percentual de respostas positivas da escola, de 0 a 100; `null` sem informação ou sem vínculo. */
  indiceEscola: number | null;
  /** Contagens do indicador no ano; `null` sem medição. */
  coberturaIndicador: CoberturaIndicadorModel | null;
  situacaoEscola: SituacaoEscolaGastos;
  referenciaEscolas: ReferenciaParesGastosModel;
  /** Há índice da escola e despesa municipal no ano. */
  comparavel: boolean;
}

export interface ComparacaoGastosEscolaModel {
  escola: { codigo: number; nome: string };
  municipio: MunicipioGastosModel;
  regiaoImediata: string;
  conta: ContaEscolaGastos;
  classificacao: string;
  indicador: IndicadorEscolaGastos;
  rotuloIndicador: string;
  anoInicio: number;
  anoFim: number;
  fonteFinanceira: FonteGastosModel & { estagio: string; recorteContabil: string };
  fonteEscolar: string;
  fonteTerritorial: string;
  /** Um ponto por exercício do intervalo, em ordem crescente. */
  pontos: PontoGastosEscolaModel[];
  ficticio: boolean;
}
