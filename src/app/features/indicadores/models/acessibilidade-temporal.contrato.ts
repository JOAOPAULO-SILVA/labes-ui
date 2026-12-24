/**
 * Contrato da BE23 (#120), publicado na main do labes-api (PR #42):
 * `GET /acessibilidade/analise-temporal/escolas/{co_entidade}/comparacao-municipio`.
 *
 * Fonte: `app/schemas/acessibilidade_comparacao.py` e
 * `docs/acessibilidade/BE23_SERIE_ESCOLA_MUNICIPIO.md`. A rota ainda não está no
 * `openapi.json` do front; quando estiver, estes tipos dão lugar aos gerados.
 *
 * Em relação à BE13 (infraestrutura): não há `municipio` no topo da resposta (cada ponto traz o
 * município histórico), nem `indicadores` ou `pibid` entre os parâmetros. O índice usa sempre as
 * 15 métricas, o intervalo precisa de pelo menos três anos e há um estado novo,
 * `municipio_historico_indisponivel`.
 */
import { RedeEnsinoModel } from './infraestrutura.models';

export type SituacaoComparacaoAcessibilidadeDto =
  | 'disponivel'
  | 'escola_sem_dados'
  | 'sem_pares_validos'
  | 'sem_pares_municipio'
  | 'municipio_historico_indisponivel';

export interface ComposicaoIndicadorAcessibilidadeDto {
  quantidade_presentes: number;
  quantidade_validos: number;
  quantidade_sem_dados: number;
  percentual_presentes: number | null;
  cobertura_percentual: number | null;
}

export interface PontoComparacaoAcessibilidadeDto {
  ano: number;
  situacao: SituacaoComparacaoAcessibilidadeDto;
  municipio_referencia: { co_municipio: number; no_municipio: string | null } | null;
  registro_historico_disponivel: boolean;
  municipio_historico_disponivel: boolean;
  indice_escola_percentual: number | null;
  quantidade_indicadores_presentes: number;
  quantidade_indicadores_validos: number;
  total_indicadores: number;
  cobertura_indicadores_percentual: number;
  media_municipal_percentual: number | null;
  diferenca_pontos_percentuais: number | null;
  quantidade_pares_validos: number;
  denominador_pares: number;
  cobertura_pares_percentual: number | null;
  /** 1 = presente, 0 = ausente, `null` = sem informação; `qt_*` e `tp_aee` já viram presença. */
  composicao_escola: Record<string, number | null>;
  composicao_municipal: Record<string, ComposicaoIndicadorAcessibilidadeDto> | null;
}

export interface ComparacaoAcessibilidadeResponseDto {
  descricao: 'comparacao_acessibilidade_escola_municipio';
  data: {
    escola: { co_entidade: number; no_entidade: string };
    filtros: { rede_ensino: RedeEnsinoModel[]; ano_inicio: number; ano_fim: number };
    metodologia: {
      versao: string;
      homologada: boolean;
      anos: number[];
      indicadores: string[];
      total_indicadores: number;
      fonte_vinculo_historico: string;
      regra_indicadores_quantitativos: string;
      avisos: string[];
    };
    serie: PontoComparacaoAcessibilidadeDto[];
  };
}

/** Parâmetros aceitos pela BE23 (`rede_ensino` repetível). */
export interface ParametrosComparacaoAcessibilidadeDto {
  rede_ensino?: RedeEnsinoModel[];
  ano_inicio: number;
  ano_fim: number;
}

/** A BE23 recusa (422) intervalos com menos de três anos inclusivos (`ano_fim - ano_inicio < 2`). */
export const MINIMO_ANOS_BE23 = 3;
