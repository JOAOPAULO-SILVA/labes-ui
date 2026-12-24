import type { PlotlyFigure } from '../../../core/api/models/plotly-figure';
import type { Paginacao } from '../../../core/api/models/paginacao';

export interface MetricaFiltroModel {
  chave: string;
  label: string;
}

export interface MunicipioFiltroModel {
  codigo: number;
  nome: string;
}

export interface DadosFiltrosModel {
  anos: number[];
  metricas: MetricaFiltroModel[];
  municipios: MunicipioFiltroModel[];
  rede_ensino?: string[];
  tp_localizacao?: string[];
}

export interface EscolaGeoEntryModel {
  co_entidade: number;
  no_entidade: string;
  no_bairro?: string | null;
  latitude: number;
  longitude: number;
  no_municipio: string | null;
  /** Código IBGE do município (geojson); `null` quando ausente. */
  co_municipio: number | null;
  no_tp_dependencia?: string | null;
  no_tp_localizacao?: string | null;
}

export interface GraficoModel {
  plotly: PlotlyFigure;
  tipo: string;
  titulo: string;
  [key: string]: unknown;
}

export interface GraficoListaModel extends GraficoModel {
  chave: string;
}

export interface PainelInfraestruturaModel {
  descricao: string;
  graficos: { [key: string]: GraficoModel };
}

export interface PainelEscolasModel {
  grafico: GraficoModel;
  paginacao: Paginacao;
}

export type ClassificacaoInfraestruturaModel = 'Boa' | 'Média' | 'Baixa' | 'Inexistente';

export interface MapaPontoModel {
  co_entidade: number;
  nome: string;
  municipio?: string | null;
  latitude: number;
  longitude: number;
  score: number;
  classificacao: ClassificacaoInfraestruturaModel;
  no_bairro?: string | null;
  no_tp_dependencia?: string | null;
  no_tp_localizacao?: string | null;
  pibid?: number | null;
  in_agua_potavel?: number | null;
  in_energia_rede_publica?: number | null;
  in_esgoto_rede_publica?: number | null;
  in_lixo_servico_coleta?: number | null;
  in_banheiro?: number | null;
  in_banheiro_pne?: number | null;
  in_biblioteca?: number | null;
  in_sala_leitura?: number | null;
  in_laboratorio_ciencias?: number | null;
  in_laboratorio_informatica?: number | null;
  in_sala_multiuso?: number | null;
  in_sala_atendimento_especial?: number | null;
  in_cozinha?: number | null;
  in_refeitorio?: number | null;
  in_quadra_esportes?: number | null;
  in_patio_coberto?: number | null;
  in_auditorio?: number | null;
  [key: string]: unknown;
}

export interface MapaInfraestruturaModel {
  descricao: string;
  pontos: MapaPontoModel[];
}

export interface AnaliseTemporalModel {
  descricao: string;
  graficos: { [key: string]: GraficoModel };
  listaGraficos: GraficoListaModel[];
}

/** Opção da busca de escolas: identifica uma única escola pelo `co_entidade`. */
export interface EscolaBuscaModel {
  co_entidade: number;
  nome: string;
  municipio: string | null;
  /** Código IBGE do município; usado na visão Município (FE16). */
  codigoMunicipio: number | null;
  dependencia: string | null;
  localizacao: string | null;
}

/** Dependência administrativa aceita pelas rotas BE13/BE15 (`rede_ensino`). */
export type RedeEnsinoModel = 'Federal' | 'Estadual' | 'Municipal' | 'Privada';

export const REDES_ENSINO: readonly RedeEnsinoModel[] = [
  'Federal',
  'Estadual',
  'Municipal',
  'Privada',
];

/** Recorte de uma consulta temporal (REQ07): rede opcional e intervalo de anos. */
export interface RecorteTemporalModel {
  /** Vazio = todas as dependências administrativas. */
  rede_ensino: RedeEnsinoModel[];
  ano_inicio: number;
  ano_fim: number;
}

export type SituacaoComparacaoMunicipioModel =
  | 'disponivel'
  | 'escola_sem_dados'
  | 'sem_pares_validos'
  | 'sem_pares_municipio'
  /** BE23: a escola tem dados no ano, mas sem vínculo com o município histórico. */
  | 'municipio_historico_indisponivel';

/** Ponto anual da comparação Escola × Município. `null` é ausência de dado, nunca zero. */
export interface PontoComparacaoMunicipioModel {
  ano: number;
  situacao: SituacaoComparacaoMunicipioModel;
  indice_escola_percentual: number | null;
  media_municipal_percentual: number | null;
  diferenca_pontos_percentuais: number | null;
  quantidade_indicadores_presentes: number;
  quantidade_indicadores_validos: number;
  total_indicadores: number;
  cobertura_indicadores_percentual: number | null;
  quantidade_pares_validos: number;
  denominador_pares: number;
  cobertura_pares_percentual: number | null;
  /** Município histórico da escola no ano; `null` em lacuna. */
  municipio_referencia: { co_municipio: number; no_municipio: string } | null;
  /** `false` quando o ano é uma lacuna: a escola não tem registro no Censo daquele ano. */
  registro_historico_disponivel: boolean;
  /** Alerta informativo: menos de 60% dos indicadores da escola são válidos no ano. */
  cobertura_indicadores_reduzida: boolean;
  /** Valor de cada indicador da escola no ano (1 = sim, 0 = não, null = sem dados). */
  composicao_escola: Record<string, 0 | 1 | null>;
  /** Contagens de cada indicador entre as demais escolas do município; `null` sem pares. */
  composicao_municipal: Record<string, ComposicaoMunicipalIndicadorModel> | null;
}

export interface ComposicaoMunicipalIndicadorModel {
  quantidade_presentes: number;
  quantidade_validos: number;
  quantidade_sem_dados: number;
  quantidade_escolas_referencia: number;
  percentual_presentes: number | null;
  cobertura_percentual: number | null;
}

export interface MetodologiaComparacaoMunicipioModel {
  versao: string;
  homologada: boolean;
  anos: number[];
  indicadores: string[];
  total_indicadores: number;
  cobertura_minima_percentual: number | null;
  observacao: string;
  avisos: string[];
}

export interface ComparacaoEscolaMunicipioModel {
  /** Recorte efetivamente aplicado pela API (BE13). */
  filtros: RecorteTemporalModel;
  escola: { co_entidade: number; no_entidade: string };
  municipio: { co_municipio: number; no_municipio: string };
  metodologia: MetodologiaComparacaoMunicipioModel;
  serie: PontoComparacaoMunicipioModel[];
}

/** Série pronta para o gráfico: anos crescentes, um índice por ano e `null` nas lacunas. */
export interface SerieGraficoComparacaoModel {
  anos: number[];
  escola: (number | null)[];
  mediaMunicipal: (number | null)[];
  pontos: PontoComparacaoMunicipioModel[];
}

export type ValorIndicadorModel = 'sim' | 'nao' | 'sem_dados';

export interface ItemComposicaoIndiceModel {
  chave: string;
  label: string;
  valor: ValorIndicadorModel;
}

/** Um indicador entre as demais escolas do município; `percentual` nulo sem válidos. */
export interface ItemComposicaoTerritorialModel {
  chave: string;
  label: string;
  presentes: number;
  validos: number;
  semDados: number;
  referencia: number;
  percentual: number | null;
  /** 100 × válidos / escolas de referência; informativa, sem classificação. */
  cobertura: number | null;
}

export type CodigoErroComparacaoMunicipioModel =
  | 'not_found'
  | 'validation_error'
  | 'internal_error'
  | 'warehouse_unavailable'
  | 'source_data_inconsistent'
  | 'network_error';

export interface ErroComparacaoMunicipioModel {
  codigo: CodigoErroComparacaoMunicipioModel;
  mensagem: string;
}

/** Recorte da visão Município (BE15): rede, anos e os indicadores escolhidos. */
export interface RecorteMunicipioModel extends RecorteTemporalModel {
  indicadores: string[];
}

/**
 * Situação de um ano na visão Município (BE15). `denominador_zero`: nenhuma escola elegível
 * no recorte, o que não é cobertura de 0%. `sem_dados`: há escolas, mas nenhuma com
 * informação válida nos indicadores escolhidos.
 */
export type SituacaoAnoMunicipioModel = 'com_dados' | 'sem_dados' | 'denominador_zero';

export interface IndicadorAnoMunicipioModel {
  quantidade_presentes: number;
  quantidade_validos: number;
  quantidade_sem_dados: number;
  percentual_presentes: number | null;
  cobertura_percentual: number | null;
}

/** Ano da série municipal. `null` na cobertura é ausência de cálculo, nunca zero. */
export interface PontoMunicipioModel {
  ano: number;
  situacao: SituacaoAnoMunicipioModel;
  cobertura_media_percentual: number | null;
  quantidade_escolas: number;
  quantidade_escolas_com_informacao: number;
  quantidade_escolas_sem_dados: number;
  indicadores: Record<string, IndicadorAnoMunicipioModel>;
}

export interface VisaoTemporalMunicipioModel {
  /** Recorte efetivamente aplicado pela API. */
  filtros: RecorteMunicipioModel;
  municipio: { co_municipio: number; no_municipio: string };
  metodologia: { versao: string; homologada: boolean; formula: string; avisos: string[] };
  serie: PontoMunicipioModel[];
}

export interface GeoJsonGeometryModel {
  type: string;
  coordinates: unknown;
}

export interface GeoJsonFeaturePropertiesModel {
  [key: string]: unknown;
}

export interface GeoJsonFeatureModel {
  type: 'Feature';
  geometry: GeoJsonGeometryModel;
  properties: GeoJsonFeaturePropertiesModel;
}

export interface GeoJsonFeatureCollectionModel {
  type: 'FeatureCollection';
  features: GeoJsonFeatureModel[];
}

export interface MapaMunicipioResumoModel {
  municipio: string | null;
  media_score: number;
  quantidade_escolas: number;
  classificacao: ClassificacaoInfraestruturaModel;
  cor: string;
  pibid_total?: number | null;
}

export interface MapaMunicipioGeoJsonPropertiesModel extends GeoJsonFeaturePropertiesModel {
  CD_MUN: string;
  NM_MUN: string;
  media_score: number;
  quantidade_escolas: number;
  classificacao_infraestrutura_municipio: ClassificacaoInfraestruturaModel;
  cor: string;
  pibid_total?: number | null;
}

export interface MapaMunicipioGeoJsonModel extends GeoJsonFeatureModel {
  properties: MapaMunicipioGeoJsonPropertiesModel;
}

export interface MapaMunicipioGeoJsonCollectionModel {
  type: 'FeatureCollection';
  features: MapaMunicipioGeoJsonModel[];
}
