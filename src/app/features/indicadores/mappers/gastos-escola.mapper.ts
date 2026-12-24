/**
 * BE21 (#115) → models da Análise por Escola em Gastos com Educação (FE24 #116). Funções puras.
 * Decimais chegam como texto (`"68799916.83"`) e viram número; ausência continua `null` e nunca
 * vira zero.
 */
import {
  CoberturaIndicadorDto,
  ComparacaoAnualEscolaDto,
  EscolasElegiveisResponseDto,
  GastosEscolaResponseDto,
  ReferenciaParesDto,
} from '../models/gastos-educacao.contrato';
import { CLASSIFICACOES_EDUCACAO } from '../models/gastos-educacao.models';
import {
  CoberturaIndicadorModel,
  ComparacaoGastosEscolaModel,
  EscolaGastosModel,
  INDICADORES_ESCOLA_GASTOS,
  PontoGastosEscolaModel,
  ReferenciaParesGastosModel,
} from '../models/gastos-escola.models';
import { ErroComparacaoMunicipioModel } from '../models/infraestrutura.models';
import { cargaMaisRecente, mapErroGastos } from './gastos-educacao.mapper';
import { mapComparacaoEscolaMunicipioErro } from './infraestrutura.mapper';

/** Texto da API → número; vazio, `null` ou inválido viram `null`. */
function lerDecimal(valor: string | null | undefined): number | null {
  if (valor === null || valor === undefined || valor.trim() === '') return null;
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

function mapReferencia(dto: ReferenciaParesDto): ReferenciaParesGastosModel {
  const media = dto.disponibilidade === 'disponivel' ? lerDecimal(dto.media) : null;
  return {
    media,
    unidade: dto.unidade,
    // "Disponível" sem número válido é tratado como falta de pares válidos.
    disponibilidade:
      dto.disponibilidade === 'disponivel' && media === null
        ? 'sem_pares_validos'
        : dto.disponibilidade,
    paresValidos: dto.pares_validos,
    paresElegiveis: dto.pares_elegiveis,
  };
}

const contagem = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;

/** Contagens coerentes (positivos ≤ válidos ≤ total, total > 0); o resto vira `null`. */
function mapCobertura(
  dto: CoberturaIndicadorDto | null | undefined,
): CoberturaIndicadorModel | null {
  if (!dto) return null;
  const { positivos, validos, total } = dto;
  const coerente =
    contagem(positivos) &&
    contagem(validos) &&
    contagem(total) &&
    total > 0 &&
    validos <= total &&
    positivos <= validos;
  return coerente ? { positivos, validos, total } : null;
}

function mapPonto(dto: ComparacaoAnualEscolaDto): PontoGastosEscolaModel {
  const g = dto.gasto_municipal;
  const gasto = g.disponibilidade === 'declarado' ? lerDecimal(g.valor) : null;
  const cobertura =
    dto.situacao_escola === 'sem_vinculo' ? null : mapCobertura(dto.cobertura_indicador);
  const lido =
    dto.situacao_escola === 'disponivel' ? lerDecimal(dto.indicador_escola_percentual) : null;
  // Percentual de 0 a 100; com medição, exige ao menos uma resposta válida (como a BE21).
  const indice =
    lido !== null && lido >= 0 && lido <= 100 && cobertura?.validos !== 0 ? lido : null;
  return {
    ano: g.ano,
    gastoMunicipal: gasto,
    disponibilidadeGasto:
      g.disponibilidade === 'declarado' && gasto === null ? 'sem_valor' : g.disponibilidade,
    referenciaRegional: mapReferencia(dto.referencia_regional),
    municipiosComDados: [...dto.municipios_com_dados],
    indiceEscola: indice,
    coberturaIndicador: cobertura,
    situacaoEscola:
      dto.situacao_escola === 'disponivel' && indice === null ? 'sem_dados' : dto.situacao_escola,
    referenciaEscolas: mapReferencia(dto.referencia_escolas),
    comparavel: dto.comparavel && gasto !== null && indice !== null,
  };
}

/** Um ponto por exercício, em ordem crescente (fica o primeiro de um ano repetido). */
export function mapComparacaoGastosEscola(
  dto: GastosEscolaResponseDto,
  ficticio: boolean,
): ComparacaoGastosEscolaModel {
  const d = dto.data;
  const porAno = new Map<number, PontoGastosEscolaModel>();
  for (const ponto of d.pontos.map(mapPonto)) {
    if (!porAno.has(ponto.ano)) porAno.set(ponto.ano, ponto);
  }
  const fonte = d.fonte_financeira;
  return {
    escola: { codigo: d.filtros.co_entidade, nome: d.no_entidade },
    municipio: { codigo: d.municipio.co_municipio, nome: d.municipio.no_municipio },
    regiaoImediata: d.regiao_imediata,
    conta: d.filtros.conta,
    classificacao: CLASSIFICACOES_EDUCACAO[d.filtros.conta],
    indicador: d.filtros.indicador,
    rotuloIndicador: INDICADORES_ESCOLA_GASTOS[d.filtros.indicador],
    anoInicio: d.filtros.ano_inicio,
    anoFim: d.filtros.ano_fim,
    // O OpenAPI marca os campos da fonte como opcionais (têm valor fixo no back).
    fonteFinanceira: {
      nome: fonte.nome ?? 'DCA/Siconfi',
      anexo: fonte.anexo ?? 'I-E',
      dataCarga: cargaMaisRecente(d.pontos.map((p) => p.gasto_municipal.data_carga)),
      estagio: fonte.estagio ?? 'liquidada',
      recorteContabil: fonte.recorte_contabil ?? 'exceto_intraorcamentarias',
    },
    fonteEscolar: d.fonte_escolar,
    fonteTerritorial: d.fonte_territorial,
    pontos: [...porAno.values()].sort((a, b) => a.ano - b.ano),
    ficticio,
  };
}

/**
 * Seletor de escolas da BE21: uma opção por INEP, em ordem alfabética, com os anos de vínculo
 * em ordem crescente. Escola sem nenhum ano elegível no período fica de fora.
 */
export function mapEscolasElegiveis(
  dto: EscolasElegiveisResponseDto,
  coMunicipio: number,
): EscolaGastosModel[] {
  const porCodigo = new Map<number, EscolaGastosModel>();
  for (const e of dto.data) {
    const anos = [...new Set(e.anos_elegiveis)].filter(Number.isInteger).sort((a, b) => a - b);
    if (porCodigo.has(e.co_entidade) || !anos.length) continue;
    porCodigo.set(e.co_entidade, {
      codigo: e.co_entidade,
      nome: e.no_entidade.trim() || `Escola ${e.co_entidade}`,
      codigoMunicipio: coMunicipio,
      anosElegiveis: anos,
    });
  }
  return [...porCodigo.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

export const MENSAGEM_ESCOLA_SEM_VINCULO =
  'A escola não tem vínculo elegível no período escolhido. A análise considera escolas da rede municipal que oferecem Ensino Fundamental nos municípios do SIE.';

/** Mesmos códigos das demais consultas; o 404 da BE21 significa escola sem vínculo elegível. */
export function mapErroGastosEscola(erro: unknown): ErroComparacaoMunicipioModel {
  const base = mapComparacaoEscolaMunicipioErro(erro, 'escola');
  return base.codigo === 'not_found' ? { ...base, mensagem: MENSAGEM_ESCOLA_SEM_VINCULO } : base;
}

/** Erros da lista de escolas falam do município (o 404 é município fora do SIE). */
export function mapErroEscolasElegiveis(erro: unknown): ErroComparacaoMunicipioModel {
  return mapErroGastos(erro);
}
