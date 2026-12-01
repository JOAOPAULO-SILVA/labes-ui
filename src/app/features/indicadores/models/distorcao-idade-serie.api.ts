/**
 * Formato das respostas da proposta de contrato da distorção idade-série
 * (`docs/contratos/distorcao-idade-serie.md`, rotas 3.1 e 3.4).
 *
 * Provisório: quando a BE16/BE17 publicarem o OpenAPI, estes tipos dão lugar aos gerados
 * em `core/api` (`npm run generate:api`). Só a facade, o mapper e os dados fictícios usam
 * este arquivo; páginas e componentes trabalham com os models.
 */

export type EstadoTaxaDistorcaoDto = 'disponivel' | 'nao_informado' | 'sem_registro';

export interface PontoDistorcaoDto {
  ano: number;
  taxa_percentual: number | null;
  estado: EstadoTaxaDistorcaoDto;
}

export interface VariacaoDistorcaoDto {
  ano_inicial: number;
  taxa_inicial: number | null;
  ano_final: number;
  taxa_final: number | null;
  pontos_percentuais: number | null;
  situacao: 'calculada' | 'indisponivel';
  motivo: 'taxa_inicial_indisponivel' | 'taxa_final_indisponivel' | 'ambas_indisponiveis' | null;
}

export interface SerieIndicadorDistorcaoDto {
  indicador: string;
  pontos: PontoDistorcaoDto[];
  variacao: VariacaoDistorcaoDto;
}

export interface MunicipioDistorcaoDto {
  co_municipio: number;
  no_municipio: string;
}

export interface FonteDistorcaoDto {
  nome: string;
  url: string | null;
  anos_referencia: number[];
  /** A BE16 omite o campo em cargas antigas, sem metadado. */
  data_carga?: string | null;
}

export interface MetodologiaDistorcaoDto {
  versao: string;
  homologada: boolean;
  definicao: string;
  precisao_casas_decimais: number;
  avisos: string[];
}

export interface IndicadorCatalogoDistorcaoDto {
  chave: string;
  rotulo: string;
  etapa: 'fundamental' | 'medio';
  nivel: 'etapa' | 'subetapa' | 'serie';
  ordem: number;
}

/** `GET /distorcao-idade-serie/filtros` */
export interface FiltrosDistorcaoResponseDto {
  descricao: 'filtros_distorcao_idade_serie';
  data: {
    municipios: MunicipioDistorcaoDto[];
    anos: number[];
    dependencias: string[];
    localizacoes: string[];
    indicadores: IndicadorCatalogoDistorcaoDto[];
    fonte: FonteDistorcaoDto;
  };
}

/** Parâmetros de `GET /distorcao-idade-serie/municipios/{co_municipio}/serie`. */
export interface ParametrosSerieDistorcaoDto {
  co_municipio: number;
  ano_inicio: number;
  ano_fim: number;
  dependencia: string;
  localizacao: string;
  indicadores: string[];
}

/** `GET /distorcao-idade-serie/municipios/{co_municipio}/serie` */
export interface SerieTemporalDistorcaoResponseDto {
  descricao: 'analise_temporal_distorcao_idade_serie_municipio';
  data: {
    municipio: MunicipioDistorcaoDto;
    filtros: {
      ano_inicio: number;
      ano_fim: number;
      dependencia: string;
      localizacao: string;
      indicadores: string[];
    };
    series: SerieIndicadorDistorcaoDto[];
    fonte: FonteDistorcaoDto;
    metodologia: MetodologiaDistorcaoDto;
  };
}
