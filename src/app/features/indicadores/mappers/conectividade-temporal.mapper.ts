/** BE24 → models da análise temporal de conectividade (FE29, FE30). Funções puras. */
import {
  ComparacaoConectividadeResponseDto,
  FiltrosConectividadeTemporalDto,
  IndicadorAgregadoConectividadeDto,
  IndicadorComparacaoConectividadeDto,
  IndicadorEscolaConectividadeDto,
  MunicipioConectividadeTemporalResponseDto,
  PontoComparacaoConectividadeDto,
  PontoMunicipioConectividadeDto,
} from '../models/conectividade-temporal.contrato';
import {
  AgregadoMetricaConectividadeModel,
  ComparacaoEscolaConectividadeModel,
  MunicipioConectividadeModel,
  PontoEscolaConectividadeModel,
  PontoMunicipioConectividadeModel,
  RecorteConectividadeModel,
  ReferenciaMetricaConectividadeModel,
  ValorEscolaConectividadeModel,
} from '../models/conectividade-temporal.models';

const MUNICIPIO_SEM_NOME = 'Município não informado';

function mapRecorte(filtros: FiltrosConectividadeTemporalDto): RecorteConectividadeModel {
  return {
    rede_ensino: [...filtros.rede_ensino],
    pibid: filtros.pibid,
    ano_inicio: filtros.ano_inicio,
    ano_fim: filtros.ano_fim,
    indicadores: [...filtros.indicadores],
  };
}

export function mapAgregadoConectividade(
  dto: IndicadorAgregadoConectividadeDto,
): AgregadoMetricaConectividadeModel {
  return {
    tipo: dto.tipo,
    unidade: dto.unidade,
    regraCalculo: dto.regra_calculo,
    elegiveis: dto.quantidade_escolas_elegiveis,
    validas: dto.quantidade_escolas_validas,
    semDados: dto.quantidade_escolas_sem_dados,
    cobertura: dto.cobertura_percentual,
    presentes: dto.quantidade_presentes ?? null,
    percentual: dto.percentual_presentes ?? null,
    categorias: (dto.categorias ?? []).map((c) => ({
      codigo: c.codigo,
      descricao: c.descricao,
      quantidadeEscolas: c.quantidade_escolas,
      percentual: c.percentual_validos ?? null,
    })),
    total: dto.quantidade_total ?? null,
    escolasComQuantidade: dto.quantidade_escolas_com_quantidade ?? null,
    escolasComValorExtremo: dto.quantidade_escolas_com_valor_extremo ?? null,
    mediaPorEscola: dto.media_por_escola ?? null,
  };
}

function mapPontoMunicipio(
  ponto: PontoMunicipioConectividadeDto,
): PontoMunicipioConectividadeModel {
  return {
    ano: ponto.ano,
    situacao: ponto.situacao,
    elegiveis: ponto.quantidade_escolas_elegiveis,
    comInformacao: ponto.quantidade_escolas_com_informacao,
    semDados: ponto.quantidade_escolas_sem_dados,
    cobertura: ponto.cobertura_informacao_percentual,
    metricas: Object.fromEntries(
      Object.entries(ponto.indicadores).map(([chave, dto]) => [
        chave,
        mapAgregadoConectividade(dto),
      ]),
    ),
  };
}

export function mapMunicipioConectividadeResponse(
  dto: MunicipioConectividadeTemporalResponseDto,
): MunicipioConectividadeModel {
  const { municipio, filtros, metodologia, serie } = dto.data;
  return {
    municipio: { codigo: municipio.co_municipio, nome: municipio.no_municipio },
    recorte: mapRecorte(filtros),
    metodologia: {
      versao: metodologia.versao,
      homologada: metodologia.homologada,
      avisos: [...metodologia.avisos],
    },
    serie: serie.map(mapPontoMunicipio),
  };
}

function mapValorEscola(dto: IndicadorEscolaConectividadeDto): ValorEscolaConectividadeModel {
  return {
    tipo: dto.tipo,
    valor: dto.valor,
    informacaoDisponivel: dto.informacao_disponivel,
    descricao: dto.descricao_categoria ?? dto.descricao_valor ?? null,
    extremo: dto.valor_extremo === true,
  };
}

function mapReferencia(
  dto: IndicadorComparacaoConectividadeDto,
): ReferenciaMetricaConectividadeModel {
  return {
    ...mapAgregadoConectividade(dto),
    escolaPercentual: dto.escola_percentual ?? null,
    diferencaPontos: dto.diferenca_pontos_percentuais ?? null,
    diferencaMedia: dto.diferenca_para_media ?? null,
  };
}

function mapPontoEscola(ponto: PontoComparacaoConectividadeDto): PontoEscolaConectividadeModel {
  const m = ponto.municipio_referencia;
  return {
    ano: ponto.ano,
    situacao: ponto.situacao,
    municipioReferencia: m
      ? { codigo: m.co_municipio, nome: m.no_municipio ?? MUNICIPIO_SEM_NOME }
      : null,
    pibidEscola: ponto.pibid_escola,
    paresElegiveis: ponto.quantidade_pares_elegiveis,
    paresComInformacao: ponto.quantidade_pares_com_informacao,
    escola: Object.fromEntries(
      Object.entries(ponto.indicadores_escola).map(([chave, dto]) => [chave, mapValorEscola(dto)]),
    ),
    referencia: ponto.comparacao_municipal
      ? Object.fromEntries(
          Object.entries(ponto.comparacao_municipal).map(([chave, dto]) => [
            chave,
            mapReferencia(dto),
          ]),
        )
      : null,
  };
}

export function mapComparacaoConectividadeResponse(
  dto: ComparacaoConectividadeResponseDto,
): ComparacaoEscolaConectividadeModel {
  const { escola, filtros, metodologia, serie } = dto.data;
  return {
    escola: { codigo: escola.co_entidade, nome: escola.no_entidade },
    recorte: mapRecorte(filtros),
    metodologia: {
      versao: metodologia.versao,
      homologada: metodologia.homologada,
      avisos: [...metodologia.avisos],
      regraEscola: metodologia.regra_escola,
    },
    serie: serie.map(mapPontoEscola),
  };
}
