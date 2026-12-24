/**
 * BE22 (Taiga #117): comparação municipal das despesas com Educação, publicada na main do
 * labes-api (PR #41, `app/schemas/gastos_comparacao.py` e
 * `docs/gastos-educacao/BE22_COMPARACAO_MUNICIPAL.md`). A rota ainda não está no `openapi.json`
 * do front: quando entrar, estes tipos dão lugar aos gerados em `core/api` (como aconteceu com a
 * BE20 e a BE21) e só o mapper precisa acompanhar.
 *
 * Uma chamada traz um exercício e um estágio, com as sete contas de cada um dos dois municípios.
 * Cada município tem a própria média regional (os demais municípios do SIE na sua região
 * imediata) e a média do conjunto SIE. Decimais vêm em string com duas casas e `null` é
 * indisponível (nunca zero).
 */

/** Função 12 e as seis subfunções da DAD16, nesta ordem. */
export type CodigoContaGastosDto =
  | '12'
  | '12.361'
  | '12.362'
  | '12.364'
  | '12.365'
  | '12.366'
  | '12.367';

/** Coluna do Anexo I-E. O explorador começa pelas liquidadas (FE25). */
export type EstagioDespesaDto = 'empenhada' | 'liquidada' | 'paga';

/** Só `declarado` tem valor; zero declarado continua `declarado`. */
export type EstadoFonteDespesaDto =
  | 'declarado'
  | 'sem_linha'
  | 'estagio_indisponivel'
  | 'sem_valor'
  | 'anexo_sem_linhas'
  | 'sem_registro';

export type EstadoParticipacaoDto =
  | 'disponivel'
  | 'nao_aplicavel'
  | 'sem_linha'
  | 'estagio_indisponivel'
  | 'sem_valor'
  | 'anexo_sem_linhas'
  | 'sem_registro'
  | 'total_ausente'
  | 'total_nao_positivo';

export type StatusReferenciaDto =
  | 'nao_aplicavel'
  | 'completa'
  | 'parcial'
  | 'par_unico_baixa_cobertura'
  | 'sem_pares_territoriais'
  | 'sem_pares_com_dados_validos'
  | 'sem_dados_validos';

export interface MunicipioComparadoDto {
  co_municipio: number;
  no_municipio: string;
  co_regiao_imediata: string;
  no_regiao_imediata: string;
}

export interface FonteComparacaoGastosDto {
  nome: 'DCA/Siconfi';
  anexo: 'DCA-Anexo I-E';
  estagio: EstagioDespesaDto;
  /** Ex.: "Despesas Liquidadas". */
  coluna: string;
  recorte_contabil: 'exceto_intraorcamentarias';
  unidade: 'BRL';
}

/** Média regional ou do SIE, em reais e em participação, com os denominadores. */
export interface ReferenciaComparacaoGastosDto {
  media_valor_brl: string | null;
  municipios_validos_valor: number;
  /** Pares possíveis na região (sem o município) ou os 22 do SIE. */
  denominador_municipios: number;
  cobertura_valor_percentual: string | null;
  municipios_considerados_valor: number[];
  disponibilidade_valor: Exclude<StatusReferenciaDto, 'nao_aplicavel'>;
  media_participacao_percentual: string | null;
  municipios_validos_participacao: number | null;
  cobertura_participacao_percentual: string | null;
  municipios_considerados_participacao: number[] | null;
  disponibilidade_participacao: StatusReferenciaDto;
}

export interface ContaComparacaoGastosDto {
  conta: CodigoContaGastosDto;
  classificacao: string;
  valor_municipal_brl: string | null;
  estado_fonte: EstadoFonteDespesaDto;
  participacao_municipal_percentual: string | null;
  estado_participacao: EstadoParticipacaoDto;
  /** AAAA-MM-DD. */
  data_carga: string | null;
  url_dca: string | null;
  referencia_regional: ReferenciaComparacaoGastosDto;
  diferenca_regional_valor_brl: string | null;
  diferenca_regional_pontos_percentuais: string | null;
  comparavel_regional_valor: boolean;
  comparavel_regional_percentual: boolean | null;
  referencia_sie: ReferenciaComparacaoGastosDto;
  diferenca_sie_valor_brl: string | null;
  diferenca_sie_pontos_percentuais: string | null;
  comparavel_sie_valor: boolean;
  comparavel_sie_percentual: boolean | null;
}

export interface MunicipioComContasComparadasDto {
  municipio: MunicipioComparadoDto;
  /** As sete contas, na ordem de `CodigoContaGastosDto`. */
  contas: ContaComparacaoGastosDto[];
}

/** `GET /gastos-educacao/comparacao-municipios`. */
export interface ComparacaoMunicipalGastosResponseDto {
  descricao: 'comparacao_municipal_gastos_educacao';
  data: {
    exercicio: number;
    estagio: EstagioDespesaDto;
    recorte_contabil: 'exceto_intraorcamentarias';
    fonte: FonteComparacaoGastosDto;
    universo_sie: string;
    /** Um item por código recebido, na ordem `[a, b]`. */
    municipios: MunicipioComContasComparadasDto[];
  };
}

export interface ParametrosComparacaoMunicipiosDto {
  co_municipio_a: number;
  co_municipio_b: number;
  exercicio: number;
  estagio: EstagioDespesaDto;
}
