import {
  ConsultaAnualGastosResponseDto,
  EstadoValorGastoDto,
  FiltrosGastosEducacaoResponseDto,
  SerieGastosEducacaoResponseDto,
  ValorGastoEducacaoDto,
} from '../models/gastos-educacao.contrato';
import {
  CLASSIFICACOES_EDUCACAO,
  ConsultaAnualGastosModel,
  ExerciciosGastosModel,
  PontoSerieGastoModel,
  SerieGastosEducacaoModel,
  ValorGastoModel,
} from '../models/gastos-educacao.models';
import { ErroComparacaoMunicipioModel } from '../models/infraestrutura.models';
import { mapComparacaoEscolaMunicipioErro } from './infraestrutura.mapper';

/** Exercícios do município, sem repetição e em ordem crescente. */
export function mapExerciciosGastos(
  dto: FiltrosGastosEducacaoResponseDto,
  ficticio: boolean,
): ExerciciosGastosModel {
  const anos = [...new Set(dto.data.anos)].sort((a, b) => a - b);
  return { anos, ficticio };
}

/** `"0.00"` vira 0 (zero declarado); `null`, `sem_informacao` ou texto inválido viram `null`. */
function mapDecimal(valor: string | null, estado: EstadoValorGastoDto): number | null {
  const numero = valor === null ? NaN : Number(valor);
  return estado === 'disponivel' && Number.isFinite(numero) ? numero : null;
}

function mapValor(dto: ValorGastoEducacaoDto): ValorGastoModel {
  const valor = mapDecimal(dto.valor, dto.estado);
  return { conta: dto.conta, classificacao: CLASSIFICACOES_EDUCACAO[dto.conta], valor };
}

export function mapConsultaAnualGastos(
  dto: ConsultaAnualGastosResponseDto,
  ficticio: boolean,
): ConsultaAnualGastosModel {
  const d = dto.data;
  return {
    municipio: { codigo: d.municipio.co_municipio, nome: d.municipio.no_municipio },
    ano: d.filtros.ano,
    // O OpenAPI da BE19 marca nome, anexo e unidade como opcionais (têm valor fixo no back).
    fonte: {
      nome: d.fonte.nome ?? 'DCA/Siconfi',
      anexo: d.fonte.anexo ?? 'I-E',
      dataCarga: d.fonte.data_carga,
    },
    estagio: d.estagio,
    recorteContabil: d.recorte_contabil,
    unidade: d.unidade ?? 'BRL',
    total: mapValor(d.total_educacao),
    subfuncoes: d.subfuncoes.map((s) => {
      const base = mapValor(s);
      // A participação só vale se a subfunção tem valor (a API já zera o resto em `null`).
      const participacao =
        base.valor !== null && Number.isFinite(s.participacao_percentual)
          ? s.participacao_percentual
          : null;
      return { ...base, participacao };
    }),
    ficticio,
  };
}

/**
 * Série temporal (FE23): pontos em ordem crescente e sem ano repetido (fica o primeiro).
 * Ausência vira `null`, que interrompe a linha; `"0.00"` continua zero.
 */
export function mapSerieGastos(
  dto: SerieGastosEducacaoResponseDto,
  ficticio: boolean,
): SerieGastosEducacaoModel {
  const d = dto.data;
  const porAno = new Map<number, PontoSerieGastoModel>();
  for (const p of d.pontos) {
    if (!porAno.has(p.ano)) porAno.set(p.ano, { ano: p.ano, valor: mapDecimal(p.valor, p.estado) });
  }
  return {
    municipio: { codigo: d.municipio.co_municipio, nome: d.municipio.no_municipio },
    conta: d.filtros.conta,
    classificacao: CLASSIFICACOES_EDUCACAO[d.filtros.conta],
    fonte: { nome: d.fonte.nome, anexo: d.fonte.anexo, dataCarga: d.fonte.data_carga },
    estagio: d.estagio,
    recorteContabil: d.recorte_contabil,
    unidade: d.unidade,
    cobertura: d.cobertura
      ? { anoInicio: d.cobertura.ano_inicio, anoFim: d.cobertura.ano_fim }
      : null,
    pontos: [...porAno.values()].sort((a, b) => a.ano - b.ano),
    ficticio,
  };
}

/** Mesmos códigos e textos das demais consultas municipais (404 = município não encontrado). */
export function mapErroGastos(erro: unknown): ErroComparacaoMunicipioModel {
  return mapComparacaoEscolaMunicipioErro(erro, 'municipio');
}
