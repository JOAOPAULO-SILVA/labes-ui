/** Gastos municipais com Educação (H1 #97, FE22 #100): models usados pela tela. */

export type ContaEducacao = '12' | '12.361' | '12.362' | '12.364';

/** Rótulos das contas da DCA (Anexo I-E), na ordem em que a tabela as exibe. */
export const CLASSIFICACOES_EDUCACAO: Readonly<Record<ContaEducacao, string>> = {
  '12': 'Educação (total da função)',
  '12.361': 'Ensino Fundamental',
  '12.362': 'Ensino Médio',
  '12.364': 'Ensino Superior',
};

export interface MunicipioGastosModel {
  codigo: number;
  nome: string;
}

export interface ExerciciosGastosModel {
  /** Exercícios carregados para o município, em ordem crescente. Pode ser vazio. */
  anos: number[];
  ficticio: boolean;
}

export interface ValorGastoModel {
  conta: ContaEducacao;
  classificacao: string;
  /** Reais nominais; `0` é zero declarado e `null` é ausência ("sem informação"). */
  valor: number | null;
}

export interface SubfuncaoGastoModel extends ValorGastoModel {
  /** Participação no total oficial da função 12, em %; `null` quando indisponível. */
  participacao: number | null;
}

export interface FonteGastosModel {
  nome: string;
  anexo: string;
  /** Data da carga (AAAA-MM-DD) ou `null` quando o metadado não existe. */
  dataCarga: string | null;
}

export interface ConsultaAnualGastosModel {
  municipio: MunicipioGastosModel;
  ano: number;
  fonte: FonteGastosModel;
  /** Estágio da despesa, ex.: `liquidada`. */
  estagio: string;
  recorteContabil: string;
  unidade: 'BRL';
  total: ValorGastoModel;
  subfuncoes: SubfuncaoGastoModel[];
  ficticio: boolean;
}

/** Série temporal (H2 #98, FE23 #105). */

/**
 * Estado da classificação no exercício (BE20): só `declarado` tem valor (inclusive zero). Os
 * demais explicam a ausência, que nunca equivale a R$ 0,00.
 */
export type DisponibilidadeSerieGasto =
  | 'declarado'
  | 'sem_linha'
  | 'sem_valor'
  | 'anexo_sem_linhas'
  | 'lacuna';

export interface PontoSerieGastoModel {
  ano: number;
  /** Reais nominais; `0` é zero declarado e `null` é ausência (lacuna na linha). */
  valor: number | null;
  disponibilidade: DisponibilidadeSerieGasto;
}

export interface SerieGastosEducacaoModel {
  municipio: MunicipioGastosModel;
  conta: ContaEducacao;
  classificacao: string;
  fonte: FonteGastosModel;
  estagio: string;
  recorteContabil: string;
  unidade: 'BRL';
  /** Intervalo de exercícios carregados; `null` quando o município não tem nenhum. */
  cobertura: { anoInicio: number; anoFim: number } | null;
  /** Em ordem crescente de ano, sem repetição. */
  pontos: PontoSerieGastoModel[];
  ficticio: boolean;
}

export const CONTAS_EDUCACAO = Object.keys(CLASSIFICACOES_EDUCACAO) as ContaEducacao[];

export const ehContaEducacao = (valor: unknown): valor is ContaEducacao =>
  typeof valor === 'string' && (CONTAS_EDUCACAO as string[]).includes(valor);
