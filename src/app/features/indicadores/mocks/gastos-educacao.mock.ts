/**
 * Dados FICTÍCIOS da consulta anual de gastos com Educação, no formato exato do contrato
 * da BE19 (cliente gerado em `core/api`). Só são usados com `environment.gastosFicticio`.
 * Cada função simula uma rota e
 * recebe os mesmos parâmetros, então a facade troca a API por estes dados sem mudar mais nada.
 * A tela sempre avisa que são simulados.
 *
 * Municípios e códigos IBGE são os do SIE. Os valores são inventados de forma determinística
 * (o mesmo recorte devolve sempre o mesmo valor), exceto Mocajuba e Belém em 2024, que repetem
 * as amostras oficiais conciliadas no contrato (DCA, Anexo I-E, despesas liquidadas).
 * Regras fixas para exercitar os estados da interface:
 * - Belém: sem Ensino Superior (12.364) em todos os exercícios, como na amostra oficial;
 * - Abaetetuba, 2023: Ensino Médio com zero declarado (`"0.00"`, 0%);
 * - Acará, 2022: total da função ausente, então nenhuma participação é calculada;
 * - Altamira, 2021: recorte sem dados (as quatro contas `sem_informacao`);
 * - Gurupá: um único exercício (2024);
 * - Porto de Moz: município sem exercícios carregados (lista vazia);
 * - Breves, 2020: falha do warehouse (503), para exercitar o estado de erro.
 * Município fora do SIE responde 404 com `{ code, message }`, como a BE16.
 */
import { HttpErrorResponse } from '@angular/common/http';

import { GetConsultaAnualGastosEducacaoMunicipiosCoMunicipioGet$Params as ParametrosConsultaAnualGastos } from '../../../core/api/fn/gastos-educacao/get-consulta-anual-gastos-educacao-municipios-co-municipio-get';
import { ConsultaAnualGastosResponse } from '../../../core/api/models/consulta-anual-gastos-response';
import { ContaEducacao } from '../../../core/api/models/conta-educacao';
import { FiltrosGastosResponse } from '../../../core/api/models/filtros-gastos-response';
import { SubfuncaoGastosEducacao } from '../../../core/api/models/subfuncao-gastos-educacao';
import { MUNICIPIOS_SIE } from './distorcao-idade-serie.mock';

export const ANOS_GASTOS_FICTICIOS: readonly number[] = [2019, 2020, 2021, 2022, 2023, 2024];

const SUBFUNCOES: readonly ContaEducacao[] = ['12.361', '12.362', '12.364'];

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
type ValoresCentavos = Record<ContaEducacao, number | null>;

/** Amostras oficiais de 2024 conciliadas no contrato da BE19. */
const AMOSTRAS_OFICIAIS_2024: Readonly<Record<number, ValoresCentavos>> = {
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
  return ANOS_GASTOS_FICTICIOS;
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

function valoresFicticios(co: number, ano: number): ValoresCentavos {
  // Total entre R$ 40 mi e R$ 300 mi, crescendo cerca de 6% ao ano.
  const base = 4_000_000_000 + Math.round(semente(co) * 26_000_000_000);
  const total = Math.round(base * Math.pow(1.06, ano - 2019) * (0.97 + semente(co, ano) * 0.06));
  const fundamental = Math.round(total * (0.6 + semente(co, ano, 361) * 0.25));
  const medio = Math.round(total * semente(co, ano, 362) * 0.03);
  const superior =
    semente(co, ano, 364) < 0.4 ? null : Math.round(total * semente(co, ano, 3640) * 0.005);
  return { '12': total, '12.361': fundamental, '12.362': medio, '12.364': superior };
}

function valoresDoRecorte(co: number, ano: number): ValoresCentavos {
  const oficial = ano === 2024 ? AMOSTRAS_OFICIAIS_2024[co] : undefined;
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

const paraDecimal = (centavos: number | null): string | null =>
  centavos === null ? null : (centavos / 100).toFixed(2);

/** Mesma regra do back: duas casas, empates para longe de zero; total ≤ 0 ou ausente → `null`. */
function participacao(valor: number | null, total: number | null): number | null {
  if (valor === null || total === null || total <= 0) return null;
  return Math.round((valor * 10_000) / total) / 100;
}

/** Simula `GET /gastos-educacao/filtros?co_municipio=`. */
export function gerarExerciciosFicticios(coMunicipio: number): FiltrosGastosResponse {
  return {
    descricao: 'filtros_gastos_educacao',
    data: { anos: [...anosDoMunicipio(coMunicipio)] },
  };
}

/** Simula `GET /gastos-educacao/municipios/{co_municipio}?ano=`. */
export function gerarConsultaAnualFicticia({
  co_municipio,
  ano,
}: ParametrosConsultaAnualGastos): ConsultaAnualGastosResponse {
  const anos = anosDoMunicipio(co_municipio);
  if (!Number.isInteger(ano) || ano < 1000 || ano > 9999) {
    throw new HttpErrorResponse({ status: 422, error: { detail: 'ano inválido' } });
  }
  if (co_municipio === MUNICIPIO.breves && ano === 2020) {
    throw erroHttp(503, 'warehouse_unavailable', 'Falha simulada ao consultar o warehouse.');
  }
  const valores = anos.includes(ano)
    ? valoresDoRecorte(co_municipio, ano)
    : { '12': null, '12.361': null, '12.362': null, '12.364': null };

  const total = valores['12'];
  const subfuncoes: SubfuncaoGastosEducacao[] = SUBFUNCOES.map((conta) => ({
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
      fonte: { nome: 'DCA/Siconfi', anexo: 'I-E', data_carga: '2026-12-07' },
      estagio: 'liquidada',
      recorte_contabil: 'exceto_intraorcamentarias',
      unidade: 'BRL',
      total_educacao: {
        conta: '12',
        valor: paraDecimal(total),
        estado: total === null ? 'sem_informacao' : 'disponivel',
      },
      subfuncoes,
    },
  };
}
