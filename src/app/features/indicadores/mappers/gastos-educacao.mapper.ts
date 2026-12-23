import {
  ConsultaAnualGastosResponseDto,
  EstadoValorGastoDto,
  FiltrosGastosEducacaoResponseDto,
  SerieGastosEducacaoResponseDto,
  ValorGastoEducacaoDto,
} from '../models/gastos-educacao.contrato';
import {
  CLASSIFICACOES_EDUCACAO,
  ContaEducacao,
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
/** Exercícios aceitos pela BE20 (auditoria DAD13). */
export const ANO_INICIO_SERIE_GASTOS = 2022;
export const ANO_FIM_SERIE_GASTOS = 2025;

export interface IntervaloSerieGastos {
  /** Exercícios carregados do município dentro do limite da BE20; `null` sem nenhum. */
  cobertura: { anoInicio: number; anoFim: number } | null;
  /** O que vai para a API: a BE20 exige `ano_fim > ano_inicio`. */
  consulta: { ano_inicio: number; ano_fim: number };
}

/**
 * Intervalo da série a partir do catálogo de exercícios do município (BE19). Com um único
 * exercício, a consulta é ampliada em um ano (a série só mostra o exercício carregado); sem
 * nenhum, consulta o intervalo inteiro e a série fica vazia.
 */
export function intervaloSerieGastos(anos: readonly number[]): IntervaloSerieGastos {
  const validos = anos.filter((a) => a >= ANO_INICIO_SERIE_GASTOS && a <= ANO_FIM_SERIE_GASTOS);
  if (!validos.length) {
    return {
      cobertura: null,
      consulta: { ano_inicio: ANO_INICIO_SERIE_GASTOS, ano_fim: ANO_FIM_SERIE_GASTOS },
    };
  }
  const inicio = Math.min(...validos);
  const fim = Math.max(...validos);
  const cobertura = { anoInicio: inicio, anoFim: fim };
  if (inicio < fim) return { cobertura, consulta: { ano_inicio: inicio, ano_fim: fim } };
  return fim < ANO_FIM_SERIE_GASTOS
    ? { cobertura, consulta: { ano_inicio: inicio, ano_fim: fim + 1 } }
    : { cobertura, consulta: { ano_inicio: inicio - 1, ano_fim: fim } };
}

/**
 * Série de um município sem exercícios carregados: a tela mostra "sem exercícios" sem
 * consultar a BE20 (que responde 404 quando não há nenhuma linha no intervalo).
 */
export function serieGastosSemExercicios(
  municipio: { codigo: number; nome: string },
  conta: ContaEducacao,
  ficticio: boolean,
): SerieGastosEducacaoModel {
  return {
    municipio,
    conta,
    classificacao: CLASSIFICACOES_EDUCACAO[conta],
    fonte: { nome: 'DCA/Siconfi', anexo: 'I-E', dataCarga: null },
    estagio: 'liquidada',
    recorteContabil: 'exceto_intraorcamentarias',
    unidade: 'BRL',
    cobertura: null,
    pontos: [],
    ficticio,
  };
}

/** Data de carga mais recente entre os pontos (AAAA-MM-DD), ou `null` sem nenhuma. */
export function cargaMaisRecente(datas: readonly (string | null | undefined)[]): string | null {
  const validas = datas.filter((d): d is string => !!d).sort();
  return validas.at(-1) ?? null;
}

/**
 * Série da BE20. `cobertura` é o intervalo de exercícios carregados do município (catálogo da
 * BE19), ou `null` sem nenhum: a série fica só com os pontos dentro dele, um por ano, em ordem
 * crescente. Valor só vale com `disponibilidade: "declarado"`; o resto é ausência.
 */
export function mapSerieGastos(
  dto: SerieGastosEducacaoResponseDto,
  ficticio: boolean,
  cobertura: { anoInicio: number; anoFim: number } | null,
): SerieGastosEducacaoModel {
  const d = dto.data;
  const conta = d.filtros.conta;
  const dentro = (ano: number) =>
    !!cobertura && ano >= cobertura.anoInicio && ano <= cobertura.anoFim;
  const porAno = new Map<number, PontoSerieGastoModel>();
  for (const p of d.pontos) {
    if (!dentro(p.ano) || porAno.has(p.ano)) continue;
    const valor = p.disponibilidade === 'declarado' ? mapDecimal(p.valor, 'disponivel') : null;
    // Declarado sem número válido é tratado como linha sem valor.
    const disponibilidade =
      p.disponibilidade === 'declarado' && valor === null ? 'sem_valor' : p.disponibilidade;
    porAno.set(p.ano, { ano: p.ano, valor, disponibilidade });
  }
  const pontos = [...porAno.values()].sort((x, y) => x.ano - y.ano);
  return {
    municipio: { codigo: d.municipio.co_municipio, nome: d.municipio.no_municipio },
    conta,
    classificacao: CLASSIFICACOES_EDUCACAO[conta],
    // O OpenAPI marca os campos da fonte como opcionais (têm valor fixo no back).
    fonte: {
      nome: d.fonte?.nome ?? 'DCA/Siconfi',
      anexo: d.fonte?.anexo ?? 'I-E',
      dataCarga: cargaMaisRecente(d.pontos.filter((p) => dentro(p.ano)).map((p) => p.data_carga)),
    },
    estagio: d.fonte?.estagio ?? 'liquidada',
    recorteContabil: d.fonte?.recorte_contabil ?? 'exceto_intraorcamentarias',
    unidade: d.fonte?.unidade ?? 'BRL',
    cobertura,
    pontos,
    ficticio,
  };
}

/** Mesmos códigos e textos das demais consultas municipais (404 = município não encontrado). */
export function mapErroGastos(erro: unknown): ErroComparacaoMunicipioModel {
  return mapComparacaoEscolaMunicipioErro(erro, 'municipio');
}
