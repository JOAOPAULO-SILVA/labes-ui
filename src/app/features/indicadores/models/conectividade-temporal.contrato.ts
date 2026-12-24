/**
 * Contrato da BE24 (#123), publicado na main do labes-api (PR #43):
 * - `GET /conectividade/analise-temporal/municipios/{co_municipio}` (FE30);
 * - `GET /conectividade/analise-temporal/escolas/{co_entidade}/comparacao-municipio` (FE29).
 *
 * Fonte: `app/schemas/conectividade_temporal.py` e `docs/BE24-CONECTIVIDADE-TEMPORAL.md`. As rotas
 * ainda não estão no `openapi.json` do front; quando estiverem, estes tipos dão lugar aos gerados.
 *
 * A BE24 não calcula índice: cada métrica é agregada pelo seu tipo (presença em %, categoria
 * como distribuição, quantidade em equipamentos). Campos que não se aplicam ao tipo vêm `null`.
 */
import { RedeEnsinoModel } from './infraestrutura.models';

export type TipoMetricaConectividadeDto = 'presenca' | 'categoria' | 'quantidade';
export type SituacaoAnoMunicipioConectividadeDto = 'com_dados' | 'sem_dados' | 'denominador_zero';
export type SituacaoComparacaoConectividadeDto =
  | 'disponivel'
  | 'escola_sem_dados'
  | 'sem_pares_validos'
  | 'sem_pares_municipio'
  | 'municipio_historico_indisponivel';

export interface CategoriaConectividadeDto {
  codigo: number;
  descricao: string;
  quantidade_escolas: number;
  percentual_validos: number | null;
}

/** Agregado de uma métrica sobre um conjunto de escolas (o município ou os pares da escola). */
export interface IndicadorAgregadoConectividadeDto {
  tipo: TipoMetricaConectividadeDto;
  unidade: string;
  regra_calculo: string;
  quantidade_escolas_elegiveis: number;
  quantidade_escolas_validas: number;
  quantidade_escolas_sem_dados: number;
  cobertura_percentual: number | null;
  quantidade_presentes: number | null;
  percentual_presentes: number | null;
  categorias: CategoriaConectividadeDto[] | null;
  quantidade_total: number | null;
  quantidade_escolas_com_quantidade: number | null;
  quantidade_escolas_com_valor_extremo: number | null;
  media_por_escola: number | null;
  observacao_valor_extremo: string | null;
}

export interface FiltrosConectividadeTemporalDto {
  rede_ensino: RedeEnsinoModel[];
  pibid: boolean | null;
  ano_inicio: number;
  ano_fim: number;
  indicadores: string[];
}

export interface PontoMunicipioConectividadeDto {
  ano: number;
  quantidade_escolas_elegiveis: number;
  quantidade_escolas_com_informacao: number;
  quantidade_escolas_sem_dados: number;
  cobertura_informacao_percentual: number | null;
  situacao: SituacaoAnoMunicipioConectividadeDto;
  indicadores: Record<string, IndicadorAgregadoConectividadeDto>;
}

export interface MunicipioConectividadeTemporalResponseDto {
  descricao: 'analise_temporal_conectividade_municipio';
  data: {
    municipio: { co_municipio: number; no_municipio: string };
    filtros: FiltrosConectividadeTemporalDto;
    metodologia: {
      versao: string;
      homologada: boolean;
      formula: string;
      tipos_metricas: Record<string, TipoMetricaConectividadeDto>;
      avisos: string[];
    };
    serie: PontoMunicipioConectividadeDto[];
  };
}

/** Valor da escola-alvo numa métrica. */
export interface IndicadorEscolaConectividadeDto {
  tipo: TipoMetricaConectividadeDto;
  unidade: string;
  regra_calculo: string;
  valor: number | null;
  informacao_disponivel: boolean;
  /** Rótulo de um código especial de "não informado", quando o campo prevê. */
  descricao_valor: string | null;
  /** Só em categoria. */
  descricao_categoria?: string | null;
  /** Só em quantidade: o valor é o marcador 88888. */
  valor_extremo?: boolean;
}

/** Agregado dos pares com a posição da escola-alvo. */
export interface IndicadorComparacaoConectividadeDto extends IndicadorAgregadoConectividadeDto {
  valor_escola: number | null;
  escola_percentual: number | null;
  diferenca_pontos_percentuais: number | null;
  escola_codigo_categoria: number | null;
  descricao_categoria_escola: string | null;
  escola_informacao_disponivel: boolean | null;
  descricao_valor_escola: string | null;
  diferenca_para_media: number | null;
  valor_escola_extremo: boolean | null;
}

export interface PontoComparacaoConectividadeDto {
  ano: number;
  situacao: SituacaoComparacaoConectividadeDto;
  municipio_referencia: { co_municipio: number; no_municipio: string | null } | null;
  pibid_escola: boolean | null;
  quantidade_pares_elegiveis: number;
  quantidade_pares_com_informacao: number;
  indicadores_escola: Record<string, IndicadorEscolaConectividadeDto>;
  comparacao_municipal: Record<string, IndicadorComparacaoConectividadeDto> | null;
}

export interface ComparacaoConectividadeResponseDto {
  descricao: 'comparacao_conectividade_escola_municipio';
  data: {
    escola: { co_entidade: number; no_entidade: string };
    filtros: FiltrosConectividadeTemporalDto;
    metodologia: {
      versao: string;
      homologada: boolean;
      anos: number[];
      tipos_metricas: Record<string, TipoMetricaConectividadeDto>;
      regra_escola: string;
      fonte_vinculo_historico: string;
      avisos: string[];
    };
    serie: PontoComparacaoConectividadeDto[];
  };
}

/** Parâmetros das duas rotas (`rede_ensino` e `indicadores` repetíveis). */
export interface ParametrosConectividadeTemporalDto {
  rede_ensino?: RedeEnsinoModel[];
  pibid?: boolean;
  ano_inicio: number;
  ano_fim: number;
  indicadores?: string[];
}

/** A visão Município aceita dois anos; a comparação da escola, no mínimo três (422). */
export const MINIMO_ANOS_BE24_MUNICIPIO = 2;
export const MINIMO_ANOS_BE24_ESCOLA = 3;
