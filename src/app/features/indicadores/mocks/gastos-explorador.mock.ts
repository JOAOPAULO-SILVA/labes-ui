/**
 * Dados SIMULADOS do explorador de despesas (FE25 #118 e FE26 #119) no formato da proposta de
 * contrato da BE22 (#117), `models/gastos-explorador.contrato.ts`. Cada função simula uma rota e
 * recebe os mesmos parâmetros, então a facade troca a API por estes dados sem mudar mais nada.
 * A tela sempre avisa que a BE22 ainda não existe.
 *
 * Os valores municipais são os da auditoria da DAD15 (`despesas-liquidadas-dad15.mock.ts`), a
 * mesma base da BE19, da BE20 e da BE21, e as médias seguem as regras da DAD15:
 * - média regional: demais municípios do SIE na região imediata do principal (exclui o
 *   principal), média simples dos que têm valor; um único par é "baixa cobertura";
 * - média do SIE: os 22 municípios com informação válida, inclusive os dois selecionados;
 * - participação: 100 × subfunção / total da função 12, só com total positivo; a média
 *   percentual é a média das participações individuais (não a razão entre somas); arredonda
 *   só na saída, com empates para longe de zero;
 * - a conta 12 não tem participação (`nao_aplicavel`).
 * Com isso, Mocajuba em 2024 (12.361) repete a homologação da DAD15: participação de 84,60%,
 * média regional de 75,99% e R$ 145.951.631,99 (Cametá, Limoeiro do Ajuru e Oeiras do Pará).
 *
 * Casos SIMULADOS, que a carga real não tem, para exercitar os estados da interface:
 * - Abaetetuba, 2023, Ensino Médio: zero declarado (na DCA a conta não tem linha);
 * - Castanhal, 2023, Ensino Médio: conta sem linha no meio da série (lacuna interna);
 * - Breves: falha do warehouse (503) na tabela de 2022 e em qualquer série.
 * Acará tem Ensino Médio só em 2022 (exercício único) e Acará e Mocajuba não têm o anexo de
 * 2025: esses dois casos são reais. Município fora do SIE responde 404 e parâmetros inválidos,
 * 422, como as demais rotas de gastos.
 */
import { HttpErrorResponse } from '@angular/common/http';

import {
  DisponibilidadeExploradorDto,
  ExploradorGastosResponseDto,
  LinhaExploradorDto,
  MediaReferenciaExploradorDto,
  MedidaExploradorDto,
  MunicipioExploradorDto,
  ParametrosExploradorGastos,
  ParametrosSerieExploradorGastos,
  PontoSerieExploradorDto,
  SerieExploradorGastosResponseDto,
  ValorMunicipioExploradorDto,
} from '../models/gastos-explorador.contrato';
import { CONTAS_DCA_DAD15, DESPESAS_LIQUIDADAS_DAD15 } from './despesas-liquidadas-dad15.mock';
import { MUNICIPIOS_SIE } from './distorcao-idade-serie.mock';
import { codigoRegiaoImediata, paresRegionais, regiaoImediata } from './regioes-imediatas-sie.mock';

export const ANO_INICIO_EXPLORADOR_FICTICIO = 2022;
export const ANO_FIM_EXPLORADOR_FICTICIO = 2025;

type ContaDca = (typeof CONTAS_DCA_DAD15)[number];

/** Nomes como a BE20 devolve em `classificacao.nome`. */
const NOMES_CONTAS: Readonly<Record<ContaDca, string>> = {
  '12': 'Educação',
  '12.361': 'Ensino Fundamental',
  '12.362': 'Ensino Médio',
  '12.364': 'Ensino Superior',
};

const MUNICIPIO = {
  abaetetuba: 1500107,
  breves: 1501808,
  castanhal: 1502400,
} as const;

/** Casos simulados sobre a base real: `[município, ano, conta] → centavos (ou null)`. */
const SIMULADOS: readonly [number, number, ContaDca, number | null][] = [
  [MUNICIPIO.abaetetuba, 2023, '12.362', 0],
  [MUNICIPIO.castanhal, 2023, '12.362', null],
];

const FONTE = {
  nome: 'DCA/Siconfi',
  anexo: 'I-E',
  estagio: 'liquidada',
  recorte_contabil: 'exceto_intraorcamentarias',
  data_carga: '2026-12-15',
} as const;

const erroHttp = (status: number, corpo: object): HttpErrorResponse =>
  new HttpErrorResponse({ status, error: corpo });

const erro422 = (detail: string): HttpErrorResponse => erroHttp(422, { detail });

const erroWarehouse = (): HttpErrorResponse =>
  erroHttp(503, {
    code: 'warehouse_unavailable',
    message: 'Falha simulada ao consultar o warehouse.',
  });

const ehConta = (conta: string): conta is ContaDca =>
  (CONTAS_DCA_DAD15 as readonly string[]).includes(conta);

const ehMedida = (medida: string): medida is MedidaExploradorDto =>
  medida === 'valor' || medida === 'participacao';

const anoValido = (ano: number): boolean =>
  Number.isInteger(ano) &&
  ano >= ANO_INICIO_EXPLORADOR_FICTICIO &&
  ano <= ANO_FIM_EXPLORADOR_FICTICIO;

function municipio(co: number): MunicipioExploradorDto {
  const m = MUNICIPIOS_SIE.find((x) => x.co_municipio === co);
  if (!m || !DESPESAS_LIQUIDADAS_DAD15[co]) {
    throw erroHttp(404, { code: 'not_found', message: 'Município fora do recorte do SIE.' });
  }
  return { co_municipio: co, no_municipio: m.no_municipio };
}

interface CelulaDca {
  centavos: number | null;
  disponibilidade: 'declarado' | 'sem_linha' | 'anexo_sem_linhas' | 'sem_registro';
}

/** Valor da DCA de um município, ano e conta, já com os casos simulados. */
function celulaDca(co: number, ano: number, conta: ContaDca): CelulaDca {
  const simulado = SIMULADOS.find(([c, a, k]) => c === co && a === ano && k === conta);
  if (simulado) {
    const centavos = simulado[3];
    return { centavos, disponibilidade: centavos === null ? 'sem_linha' : 'declarado' };
  }
  const doAno = DESPESAS_LIQUIDADAS_DAD15[co]?.[ano];
  if (doAno === undefined) return { centavos: null, disponibilidade: 'sem_registro' };
  if (doAno === 'anexo_sem_linhas') return { centavos: null, disponibilidade: 'anexo_sem_linhas' };
  const centavos = doAno[CONTAS_DCA_DAD15.indexOf(conta)];
  return { centavos, disponibilidade: centavos === null ? 'sem_linha' : 'declarado' };
}

interface ValorExato {
  /** Centavos (medida `valor`) ou percentual sem arredondar (medida `participacao`). */
  valor: number | null;
  disponibilidade: DisponibilidadeExploradorDto;
}

function valorExato(
  co: number,
  ano: number,
  conta: ContaDca,
  medida: MedidaExploradorDto,
): ValorExato {
  const celula = celulaDca(co, ano, conta);
  if (medida === 'valor')
    return { valor: celula.centavos, disponibilidade: celula.disponibilidade };
  if (conta === '12') return { valor: null, disponibilidade: 'nao_aplicavel' };
  if (celula.centavos === null) return { valor: null, disponibilidade: celula.disponibilidade };
  const total = celulaDca(co, ano, '12').centavos;
  if (total === null) return { valor: null, disponibilidade: 'total_ausente' };
  if (total <= 0) return { valor: null, disponibilidade: 'total_nao_positivo' };
  return { valor: (100 * celula.centavos) / total, disponibilidade: 'declarado' };
}

/** Arredonda com empates para longe de zero, como o back (`ROUND_HALF_UP` sobre o módulo). */
function arredondar(valor: number, casas: number): number {
  const fator = 10 ** casas;
  return (Math.sign(valor) * Math.round(Math.abs(valor) * fator)) / fator;
}

/** Centavos inteiros em decimal com duas casas, sem passar por ponto flutuante. */
function centavosParaDecimal(centavos: number): string {
  const inteiro = Math.round(centavos);
  const sinal = inteiro < 0 ? '-' : '';
  const absoluto = Math.abs(inteiro);
  return `${sinal}${Math.floor(absoluto / 100)}.${String(absoluto % 100).padStart(2, '0')}`;
}

function serializar(valor: number | null, medida: MedidaExploradorDto): string | null {
  if (valor === null) return null;
  return medida === 'valor'
    ? centavosParaDecimal(arredondar(valor, 0))
    : arredondar(valor, 2).toFixed(2);
}

function celulaMunicipal(
  co: number,
  ano: number,
  conta: ContaDca,
  medida: MedidaExploradorDto,
): ValorMunicipioExploradorDto {
  const { valor, disponibilidade } = valorExato(co, ano, conta, medida);
  return { co_municipio: co, valor: serializar(valor, medida), disponibilidade };
}

/** Média simples dos municípios do grupo com valor; ausências ficam fora do denominador. */
function media(
  grupo: readonly number[],
  ano: number,
  conta: ContaDca,
  medida: MedidaExploradorDto,
): MediaReferenciaExploradorDto {
  const possiveis = grupo.length;
  if (medida === 'participacao' && conta === '12') {
    return {
      valor: null,
      estado: 'nao_aplicavel',
      municipios_considerados: [],
      municipios_possiveis: possiveis,
    };
  }
  if (possiveis === 0) {
    return {
      valor: null,
      estado: 'sem_pares_territoriais',
      municipios_considerados: [],
      municipios_possiveis: 0,
    };
  }
  const comValor = grupo
    .map((co) => ({ co, valor: valorExato(co, ano, conta, medida).valor }))
    .filter((x): x is { co: number; valor: number } => x.valor !== null);
  if (comValor.length === 0) {
    return {
      valor: null,
      estado: 'sem_pares_com_dados_validos',
      municipios_considerados: [],
      municipios_possiveis: possiveis,
    };
  }
  const soma = comValor.reduce((total, x) => total + x.valor, 0);
  const n = comValor.length;
  return {
    valor: serializar(soma / n, medida),
    // Um único par é a própria referência, com aviso de baixa cobertura (DAD15).
    estado: n === 1 ? 'par_unico_baixa_cobertura' : n < possiveis ? 'parcial' : 'completa',
    municipios_considerados: comValor.map((x) => x.co),
    municipios_possiveis: possiveis,
  };
}

const CODIGOS_SIE: readonly number[] = MUNICIPIOS_SIE.map((m) => m.co_municipio).sort(
  (a, b) => a - b,
);

function contexto(principal: number, comparado: number, medida: MedidaExploradorDto) {
  if (principal === comparado) throw erro422('Escolha dois municípios diferentes.');
  return {
    municipio_principal: municipio(principal),
    municipio_comparado: municipio(comparado),
    regiao_imediata: {
      co_regiao_imediata: codigoRegiaoImediata(principal) ?? '',
      no_regiao_imediata: regiaoImediata(principal) ?? '',
      pares_possiveis: paresRegionais(principal),
    },
    municipios_sie: CODIGOS_SIE.length,
    fonte: { ...FONTE },
    unidade: medida === 'valor' ? ('BRL' as const) : ('percentual' as const),
  };
}

function celulasDoAno(
  principal: number,
  comparado: number,
  ano: number,
  conta: ContaDca,
  medida: MedidaExploradorDto,
): Omit<PontoSerieExploradorDto, 'ano'> {
  return {
    municipios: [
      celulaMunicipal(principal, ano, conta, medida),
      celulaMunicipal(comparado, ano, conta, medida),
    ],
    media_regional: media(paresRegionais(principal), ano, conta, medida),
    media_sie: media(CODIGOS_SIE, ano, conta, medida),
  };
}

/** Simula `GET /gastos-educacao/municipios/{co_municipio}/comparativo` (BE22, FE25). */
export function gerarExploradorFicticio({
  co_municipio,
  co_municipio_comparado,
  ano,
  medida,
}: ParametrosExploradorGastos): ExploradorGastosResponseDto {
  if (!anoValido(ano)) throw erro422('Exercício fora da cobertura de 2022 a 2025.');
  if (!ehMedida(medida)) throw erro422('Medida inválida.');
  const base = contexto(co_municipio, co_municipio_comparado, medida);
  if ([co_municipio, co_municipio_comparado].includes(MUNICIPIO.breves) && ano === 2022) {
    throw erroWarehouse();
  }

  const linhas: LinhaExploradorDto[] = CONTAS_DCA_DAD15.map((conta) => ({
    conta,
    nome: NOMES_CONTAS[conta],
    conta_pai: conta === '12' ? null : '12',
    ...celulasDoAno(co_municipio, co_municipio_comparado, ano, conta, medida),
  }));

  return {
    descricao: 'comparativo_gastos_educacao',
    data: { ...base, filtros: { ano, medida }, linhas },
  };
}

/** Simula `GET /gastos-educacao/municipios/{co_municipio}/comparativo/serie-temporal` (BE22, FE26). */
export function gerarSerieExploradorFicticia({
  co_municipio,
  co_municipio_comparado,
  conta,
  medida,
  ano_inicio,
  ano_fim,
}: ParametrosSerieExploradorGastos): SerieExploradorGastosResponseDto {
  if (!anoValido(ano_inicio) || !anoValido(ano_fim) || ano_fim <= ano_inicio) {
    throw erro422('Selecione pelo menos dois exercícios em ordem crescente.');
  }
  if (!ehConta(conta)) throw erro422('Conta fora do recorte do explorador.');
  if (!ehMedida(medida)) throw erro422('Medida inválida.');
  const base = contexto(co_municipio, co_municipio_comparado, medida);
  if ([co_municipio, co_municipio_comparado].includes(MUNICIPIO.breves)) throw erroWarehouse();

  const pontos: PontoSerieExploradorDto[] = [];
  for (let ano = ano_inicio; ano <= ano_fim; ano++) {
    pontos.push({ ano, ...celulasDoAno(co_municipio, co_municipio_comparado, ano, conta, medida) });
  }

  return {
    descricao: 'serie_comparativo_gastos_educacao',
    data: {
      ...base,
      filtros: { conta, medida, ano_inicio, ano_fim },
      classificacao: { conta, nome: NOMES_CONTAS[conta] },
      pontos,
    },
  };
}
