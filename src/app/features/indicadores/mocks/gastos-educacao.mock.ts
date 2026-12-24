/**
 * Dados FICTÍCIOS da consulta anual de gastos com Educação, no formato exato do contrato
 * da BE19 e da BE20 (`models/gastos-educacao.contrato.ts`). Cada função simula uma rota e
 * recebe os mesmos parâmetros, então a facade troca a API por estes dados sem mudar mais nada.
 * A tela sempre avisa que são simulados.
 *
 * Municípios e códigos IBGE são os do SIE. Os valores são inventados de forma determinística
 * (o mesmo recorte devolve sempre o mesmo valor), exceto Mocajuba em 2023 e 2024 e Belém em 2024,
 * que repetem as amostras oficiais conciliadas no contrato da BE19 e na auditoria da DAD13 (#103)
 * (DCA, Anexo I-E, despesas liquidadas).
 * Regras fixas para exercitar os estados da interface:
 * - Belém: sem Ensino Superior (12.364) em todos os exercícios, como na amostra oficial;
 * - Abaetetuba, 2023: Ensino Médio com zero declarado (`"0.00"`, 0%);
 * - Acará, 2022: total da função ausente, então nenhuma participação é calculada;
 * - Altamira, 2021: recorte sem dados (as quatro contas `sem_informacao`);
 * - Gurupá: um único exercício (2024);
 * - Acará e Mocajuba: sem 2025 (anexo sem linhas), como na auditoria da DAD13 (os demais vão até 2025);
 * - Porto de Moz: município sem exercícios carregados (lista vazia);
 * - Breves, 2020: falha do warehouse (503), para exercitar o estado de erro.
 * Município fora do SIE responde 404 com `{ code, message }`, como a BE16.
 *
 * A série temporal (FE23, contrato da BE20) usa os mesmos valores por exercício, então coincide
 * com a consulta anual, só no intervalo pedido (2022–2025). Ano fora do catálogo do município é
 * `lacuna`; exercício sem nenhuma conta é `anexo_sem_linhas`; conta ausente é `sem_linha`.
 * Abaetetuba tem zero no Ensino Médio em 2023, Belém não tem Ensino Superior e a série de
 * Breves falha (503).
 */
import { HttpErrorResponse } from '@angular/common/http';

import {
  ConsultaAnualGastosResponseDto,
  ContaEducacaoDto,
  FiltrosGastosEducacaoResponseDto,
  ParametrosConsultaAnualGastos,
  ParametrosSerieGastos,
  PontoSerieGastosEducacaoDto,
  SerieGastosEducacaoResponseDto,
  SubfuncaoGastosEducacaoDto,
} from '../models/gastos-educacao.contrato';
import { MUNICIPIOS_SIE } from './distorcao-idade-serie.mock';

export const ANOS_GASTOS_FICTICIOS: readonly number[] = [2019, 2020, 2021, 2022, 2023, 2024, 2025];

/** Como na auditoria da DAD13 (#103): Acará e Mocajuba não têm o anexo de 2025 na DCA. */
const SEM_2025: ReadonlySet<number> = new Set([1500206, 1504604]);

const SUBFUNCOES: readonly ContaEducacaoDto[] = ['12.361', '12.362', '12.364'];

/** Nomes das classificações como a BE20 devolve em `classificacao.nome`. */
const CLASSIFICACAO_DCA: Readonly<Record<ContaEducacaoDto, string>> = {
  '12': 'Educação',
  '12.361': 'Ensino Fundamental',
  '12.362': 'Ensino Médio',
  '12.364': 'Ensino Superior',
};

const MUNICIPIO = {
  abaetetuba: 1500107,
  acara: 1500206,
  altamira: 1500602,
  belem: 1501402,
  breves: 1501808,
  gurupa: 1503101,
  mocajuba: 1504604,
  portoDeMoz: 1505908,
} as const;

/** Valores em centavos; `null` é ausência da conta. */
type ValoresCentavos = Record<ContaEducacaoDto, number | null>;

/** Amostras oficiais, por exercício e município: contrato da BE19 (2024) e DAD13 (Mocajuba 2023). */
const AMOSTRAS_OFICIAIS: Readonly<Record<number, Readonly<Record<number, ValoresCentavos>>>> = {
  2023: {
    [MUNICIPIO.mocajuba]: {
      '12': 8_036_700_192,
      '12.361': 7_049_054_916,
      '12.362': 129_368_875,
      '12.364': 3_375_810,
    },
  },
  2024: {
    [MUNICIPIO.mocajuba]: {
      '12': 8_132_092_306,
      '12.361': 6_879_991_683,
      '12.362': 131_173_256,
      '12.364': 8_271_535,
    },
    [MUNICIPIO.belem]: {
      '12': 86_284_790_251,
      '12.361': 50_675_714_427,
      '12.362': 199_176_294,
      '12.364': null,
    },
  },
};

const erroHttp = (status: number, code: string, message: string): HttpErrorResponse =>
  new HttpErrorResponse({ status, error: { code, message } });

const nomeMunicipio = (co: number): string | undefined =>
  MUNICIPIOS_SIE.find((m) => m.co_municipio === co)?.no_municipio;

/** Exercícios do município; lança 404 para município fora do SIE. */
function anosDoMunicipio(co: number): readonly number[] {
  if (!nomeMunicipio(co)) {
    throw erroHttp(404, 'not_found', 'Município não encontrado no recorte do SIE.');
  }
  if (co === MUNICIPIO.portoDeMoz) return [];
  if (co === MUNICIPIO.gurupa) return [2024];
  return SEM_2025.has(co) ? ANOS_GASTOS_FICTICIOS.filter((a) => a < 2025) : ANOS_GASTOS_FICTICIOS;
}

/** Pseudoaleatório determinístico em [0, 1) a partir do recorte. */
function semente(...partes: number[]): number {
  let h = 2166136261;
  for (const parte of partes) {
    h ^= parte;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h % 10_000) / 10_000;
}

/** Primeira amostra oficial do município (ano e valores), se houver. */
function ancoraOficial(co: number): { ano: number; valores: ValoresCentavos } | null {
  const anos = Object.keys(AMOSTRAS_OFICIAIS)
    .map(Number)
    .sort((a, b) => a - b);
  for (const ano of anos) {
    const valores = AMOSTRAS_OFICIAIS[ano][co];
    if (valores?.['12']) return { ano, valores };
  }
  return null;
}

function valoresFicticios(co: number, ano: number): ValoresCentavos {
  // Total entre R$ 40 mi e R$ 300 mi, crescendo cerca de 6% ao ano. Com amostra oficial, os anos
  // simulados partem dela, para a série não ter saltos que a fonte não tem.
  const ancora = ancoraOficial(co);
  const base = ancora
    ? (ancora.valores['12'] ?? 0) / Math.pow(1.06, ancora.ano - 2019)
    : 4_000_000_000 + Math.round(semente(co) * 26_000_000_000);
  const total = Math.round(base * Math.pow(1.06, ano - 2019) * (0.97 + semente(co, ano) * 0.06));
  if (ancora) {
    // As subfunções mantêm a participação da amostra oficial, com variação de até ±10%.
    const parte = (conta: ContaEducacaoDto): number | null => {
      const oficial = ancora.valores[conta];
      if (oficial === null) return null;
      const fator = 0.9 + semente(co, ano, Number(conta.replace('.', ''))) * 0.2;
      return Math.round(total * (oficial / (ancora.valores['12'] ?? 1)) * fator);
    };
    return {
      '12': total,
      '12.361': parte('12.361'),
      '12.362': parte('12.362'),
      '12.364': parte('12.364'),
    };
  }
  const fundamental = Math.round(total * (0.6 + semente(co, ano, 361) * 0.25));
  const medio = Math.round(total * semente(co, ano, 362) * 0.03);
  const superior =
    semente(co, ano, 364) < 0.4 ? null : Math.round(total * semente(co, ano, 3640) * 0.005);
  return { '12': total, '12.361': fundamental, '12.362': medio, '12.364': superior };
}

function valoresDoRecorte(co: number, ano: number): ValoresCentavos {
  const oficial = AMOSTRAS_OFICIAIS[ano]?.[co];
  if (oficial) return oficial;
  const valores = valoresFicticios(co, ano);
  if (co === MUNICIPIO.belem) valores['12.364'] = null;
  if (co === MUNICIPIO.abaetetuba && ano === 2023) valores['12.362'] = 0;
  if (co === MUNICIPIO.acara && ano === 2022) valores['12'] = null;
  if (co === MUNICIPIO.altamira && ano === 2021) {
    return { '12': null, '12.361': null, '12.362': null, '12.364': null };
  }
  return valores;
}

const erroWarehouse = (): HttpErrorResponse =>
  erroHttp(503, 'warehouse_unavailable', 'Falha simulada ao consultar o warehouse.');

const FONTE_FICTICIA = {
  fonte: { nome: 'DCA/Siconfi', anexo: 'I-E', data_carga: '2026-12-07' },
  estagio: 'liquidada',
  recorte_contabil: 'exceto_intraorcamentarias',
  unidade: 'BRL',
} as const;

const paraDecimal = (centavos: number | null): string | null =>
  centavos === null ? null : (centavos / 100).toFixed(2);

/** Mesma regra do back: duas casas, empates para longe de zero; total ≤ 0 ou ausente → `null`. */
function participacao(valor: number | null, total: number | null): number | null {
  if (valor === null || total === null || total <= 0) return null;
  return Math.round((valor * 10_000) / total) / 100;
}

/** Simula `GET /gastos-educacao/filtros?co_municipio=`. */
export function gerarExerciciosFicticios(coMunicipio: number): FiltrosGastosEducacaoResponseDto {
  return {
    descricao: 'filtros_gastos_educacao',
    data: { anos: [...anosDoMunicipio(coMunicipio)] },
  };
}

/** Simula `GET /gastos-educacao/municipios/{co_municipio}?ano=`. */
export function gerarConsultaAnualFicticia({
  co_municipio,
  ano,
}: ParametrosConsultaAnualGastos): ConsultaAnualGastosResponseDto {
  const anos = anosDoMunicipio(co_municipio);
  if (!Number.isInteger(ano) || ano < 1000 || ano > 9999) {
    throw new HttpErrorResponse({ status: 422, error: { detail: 'ano inválido' } });
  }
  if (co_municipio === MUNICIPIO.breves && ano === 2020) throw erroWarehouse();
  const valores = anos.includes(ano)
    ? valoresDoRecorte(co_municipio, ano)
    : { '12': null, '12.361': null, '12.362': null, '12.364': null };

  const total = valores['12'];
  const subfuncoes: SubfuncaoGastosEducacaoDto[] = SUBFUNCOES.map((conta) => ({
    conta,
    valor: paraDecimal(valores[conta]),
    estado: valores[conta] === null ? 'sem_informacao' : 'disponivel',
    participacao_percentual: participacao(valores[conta], total),
  }));

  return {
    descricao: 'consulta_anual_gastos_educacao',
    data: {
      municipio: { co_municipio, no_municipio: nomeMunicipio(co_municipio) ?? '' },
      filtros: { ano },
      ...FONTE_FICTICIA,
      total_educacao: {
        conta: '12',
        valor: paraDecimal(total),
        estado: total === null ? 'sem_informacao' : 'disponivel',
      },
      subfuncoes,
    },
  };
}

/** Simula `GET /gastos-educacao/municipios/{co_municipio}/serie-temporal?ano_inicio=&ano_fim=&conta=` (BE20). */
export function gerarSerieGastosFicticia({
  co_municipio,
  ano_inicio,
  ano_fim,
  conta,
}: ParametrosSerieGastos): SerieGastosEducacaoResponseDto {
  const anos = anosDoMunicipio(co_municipio);
  const intervaloValido =
    Number.isInteger(ano_inicio) &&
    Number.isInteger(ano_fim) &&
    ano_inicio >= 2022 &&
    ano_fim <= 2025 &&
    ano_fim > ano_inicio;
  if (!intervaloValido || !(['12', ...SUBFUNCOES] as string[]).includes(conta)) {
    throw new HttpErrorResponse({ status: 422, error: { detail: 'parâmetros inválidos' } });
  }
  if (co_municipio === MUNICIPIO.breves) throw erroWarehouse();

  const pontos: PontoSerieGastosEducacaoDto[] = [];
  for (let ano = ano_inicio; ano <= ano_fim; ano++) {
    const base = {
      ano,
      data_carga: FONTE_FICTICIA.fonte.data_carga,
      url_dca: `https://apidatalake.tesouro.gov.br/ords/siconfi/tt/dca?an_exercicio=${ano}&id_ente=${co_municipio}&no_anexo=DCA-Anexo+I-E`,
    };
    if (!anos.includes(ano)) {
      pontos.push({
        ...base,
        valor: null,
        // Na DCA, o Anexo I-E de 2025 de Acará e Mocajuba existe, mas sem linhas (DAD13).
        disponibilidade: SEM_2025.has(co_municipio) && ano === 2025 ? 'anexo_sem_linhas' : 'lacuna',
        participacao_percentual: null,
      });
      continue;
    }
    const valores = valoresDoRecorte(co_municipio, ano);
    const valor = valores[conta];
    const anexoVazio = Object.values(valores).every((v) => v === null);
    pontos.push({
      ...base,
      valor: paraDecimal(valor),
      disponibilidade: valor !== null ? 'declarado' : anexoVazio ? 'anexo_sem_linhas' : 'sem_linha',
      participacao_percentual: conta === '12' ? null : participacao(valor, valores['12']),
    });
  }

  return {
    descricao: 'serie_temporal_gastos_educacao',
    data: {
      municipio: { co_municipio, no_municipio: nomeMunicipio(co_municipio) ?? '' },
      filtros: { ano_inicio, ano_fim, conta },
      classificacao: { conta, nome: CLASSIFICACAO_DCA[conta] },
      fonte: {
        nome: 'DCA/Siconfi',
        anexo: 'I-E',
        estagio: 'liquidada',
        recorte_contabil: 'exceto_intraorcamentarias',
        unidade: 'BRL',
      },
      pontos,
    },
  };
}
