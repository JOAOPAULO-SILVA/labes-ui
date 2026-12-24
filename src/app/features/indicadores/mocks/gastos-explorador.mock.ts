/**
 * Dados SIMULADOS do explorador de despesas (FE25 #118 e FE26 #119) no formato da BE22 (#117),
 * `models/gastos-explorador.contrato.ts`. `gerarComparacaoMunicipiosFicticia` recebe os mesmos
 * parâmetros de `GET /gastos-educacao/comparacao-municipios`, então a facade troca a API por
 * estes dados sem mudar mais nada. A tela avisa que os dados são uma prévia.
 *
 * Os valores municipais são os da matriz da DAD16 (`despesas-liquidadas-dad16.mock.ts`), a base da
 * BE22, e as médias seguem as regras do documento da BE22:
 * - média regional de cada município: demais municípios do SIE na sua região imediata (exclui o
 *   próprio), média simples dos que têm valor; um único par é "baixa cobertura";
 * - média do SIE: os 22 municípios com informação válida, inclusive os dois selecionados;
 * - participação: 100 × subfunção / total da função 12, só com total positivo; a média
 *   percentual é a média das participações individuais (não a razão entre somas); arredonda
 *   só na saída, com empates para longe de zero;
 * - a conta 12 não tem participação (`nao_aplicavel`);
 * - diferença = município − referência, em reais e em pontos percentuais.
 * Com isso, Mocajuba em 2024 (12.361) repete o exemplo da BE22: participação de 84,60%, média
 * regional de 75,99% e R$ 145.951.631,99 (Cametá, Limoeiro do Ajuru e Oeiras do Pará).
 *
 * Casos SIMULADOS, que a carga real não tem, para exercitar os estados da interface:
 * - Abaetetuba, 2023, Ensino Médio: zero declarado (na DCA a conta não tem linha);
 * - Castanhal, 2023, Ensino Médio: conta sem linha no meio da série (lacuna interna);
 * - Breves: falha do warehouse (503) no exercício de 2022.
 * Acará tem Ensino Médio só em 2022 (exercício único) e Acará e Mocajuba não têm o anexo de
 * 2025: esses dois casos são reais. Município fora do SIE responde 404 e parâmetros inválidos,
 * 422, como a BE22. A prévia só tem despesas liquidadas, o estágio inicial da FE25.
 */
import { HttpErrorResponse } from '@angular/common/http';

import {
  ComparacaoMunicipalGastosResponseDto,
  ContaComparacaoGastosDto,
  EstadoFonteDespesaDto,
  EstadoParticipacaoDto,
  MunicipioComContasComparadasDto,
  ParametrosComparacaoMunicipiosDto,
  ReferenciaComparacaoGastosDto,
} from '../models/gastos-explorador.contrato';
import { CONTAS_DCA_DAD16, DESPESAS_LIQUIDADAS_DAD16 } from './despesas-liquidadas-dad16.mock';
import { MUNICIPIOS_SIE } from './distorcao-idade-serie.mock';
import { codigoRegiaoImediata, paresRegionais, regiaoImediata } from './regioes-imediatas-sie.mock';

export const ANO_INICIO_EXPLORADOR_FICTICIO = 2022;
export const ANO_FIM_EXPLORADOR_FICTICIO = 2025;

type ContaDca = (typeof CONTAS_DCA_DAD16)[number];

/** Nomes como a BE22 devolve em `classificacao`. */
const NOMES_CONTAS: Readonly<Record<ContaDca, string>> = {
  '12': 'Educação',
  '12.361': 'Ensino Fundamental',
  '12.362': 'Ensino Médio',
  '12.364': 'Ensino Superior',
  '12.365': 'Educação Infantil',
  '12.366': 'Educação de Jovens e Adultos',
  '12.367': 'Educação Especial',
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

const DATA_CARGA = '2026-12-21';

const erroHttp = (status: number, corpo: object): HttpErrorResponse =>
  new HttpErrorResponse({ status, error: corpo });

const erro422 = (detail: string): HttpErrorResponse => erroHttp(422, { detail });

const erroWarehouse = (): HttpErrorResponse =>
  erroHttp(503, {
    code: 'warehouse_unavailable',
    message: 'Falha simulada ao consultar o warehouse.',
  });

const anoValido = (ano: number): boolean =>
  Number.isInteger(ano) &&
  ano >= ANO_INICIO_EXPLORADOR_FICTICIO &&
  ano <= ANO_FIM_EXPLORADOR_FICTICIO;

const CODIGOS_SIE: readonly number[] = MUNICIPIOS_SIE.map((m) => m.co_municipio).sort(
  (a, b) => a - b,
);

function municipio(co: number): MunicipioComContasComparadasDto['municipio'] {
  const m = MUNICIPIOS_SIE.find((x) => x.co_municipio === co);
  if (!m || !DESPESAS_LIQUIDADAS_DAD16[co]) {
    throw erroHttp(404, { code: 'not_found', message: 'Município fora do recorte do SIE.' });
  }
  return {
    co_municipio: co,
    no_municipio: m.no_municipio,
    co_regiao_imediata: codigoRegiaoImediata(co) ?? '',
    no_regiao_imediata: regiaoImediata(co) ?? '',
  };
}

interface CelulaDca {
  centavos: number | null;
  estado: Extract<
    EstadoFonteDespesaDto,
    'declarado' | 'sem_linha' | 'anexo_sem_linhas' | 'sem_registro'
  >;
}

/** Valor da DCA de um município, ano e conta, já com os casos simulados. */
function celulaDca(co: number, ano: number, conta: ContaDca): CelulaDca {
  const simulado = SIMULADOS.find(([c, a, k]) => c === co && a === ano && k === conta);
  if (simulado) {
    const centavos = simulado[3];
    return { centavos, estado: centavos === null ? 'sem_linha' : 'declarado' };
  }
  const doAno = DESPESAS_LIQUIDADAS_DAD16[co]?.[ano];
  if (doAno === undefined) return { centavos: null, estado: 'sem_registro' };
  if (doAno === 'anexo_sem_linhas') return { centavos: null, estado: 'anexo_sem_linhas' };
  const centavos = doAno[CONTAS_DCA_DAD16.indexOf(conta)] ?? null;
  return { centavos, estado: centavos === null ? 'sem_linha' : 'declarado' };
}

/** Participação sem arredondar (0 a 100) e o estado, como na visão da DAD16. */
function participacao(
  co: number,
  ano: number,
  conta: ContaDca,
): { valor: number | null; estado: EstadoParticipacaoDto } {
  if (conta === '12') return { valor: null, estado: 'nao_aplicavel' };
  const celula = celulaDca(co, ano, conta);
  if (celula.centavos === null || celula.estado !== 'declarado') {
    return { valor: null, estado: celula.estado === 'declarado' ? 'sem_valor' : celula.estado };
  }
  const total = celulaDca(co, ano, '12').centavos;
  if (total === null) return { valor: null, estado: 'total_ausente' };
  if (total <= 0) return { valor: null, estado: 'total_nao_positivo' };
  return { valor: (100 * celula.centavos) / total, estado: 'disponivel' };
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

const reais = (centavos: number | null): string | null =>
  centavos === null ? null : centavosParaDecimal(arredondar(centavos, 0));

const percentual = (valor: number | null): string | null =>
  valor === null ? null : arredondar(valor, 2).toFixed(2);

type Grupo = 'regional' | 'sie';

/** Estado da média: a regional tem pares territoriais; a do SIE, o conjunto dos 22. */
function disponibilidade(
  grupo: Grupo,
  comDado: number,
  denominador: number,
): ReferenciaComparacaoGastosDto['disponibilidade_valor'] {
  if (grupo === 'regional' && denominador === 0) return 'sem_pares_territoriais';
  if (comDado === 0)
    return grupo === 'regional' ? 'sem_pares_com_dados_validos' : 'sem_dados_validos';
  if (grupo === 'regional' && comDado === 1) return 'par_unico_baixa_cobertura';
  return comDado < denominador ? 'parcial' : 'completa';
}

/** Média simples dos municípios do grupo com valor; ausências ficam fora do denominador. */
function referencia(
  grupo: Grupo,
  membros: readonly number[],
  ano: number,
  conta: ContaDca,
): ReferenciaComparacaoGastosDto & { valorExato: number | null; percentualExato: number | null } {
  const denominador = membros.length;
  const comValor = membros
    .map((co) => ({ co, valor: celulaDca(co, ano, conta).centavos }))
    .filter((x): x is { co: number; valor: number } => x.valor !== null);
  const valorExato = comValor.length
    ? comValor.reduce((t, x) => t + x.valor, 0) / comValor.length
    : null;
  const cobertura = (n: number) => (denominador ? percentual((100 * n) / denominador) : null);

  const base = {
    media_valor_brl: reais(valorExato),
    municipios_validos_valor: comValor.length,
    denominador_municipios: denominador,
    cobertura_valor_percentual: cobertura(comValor.length),
    municipios_considerados_valor: comValor.map((x) => x.co),
    disponibilidade_valor: disponibilidade(grupo, comValor.length, denominador),
    valorExato,
  };
  if (conta === '12') {
    return {
      ...base,
      media_participacao_percentual: null,
      municipios_validos_participacao: null,
      cobertura_participacao_percentual: null,
      municipios_considerados_participacao: null,
      disponibilidade_participacao: 'nao_aplicavel',
      percentualExato: null,
    };
  }
  const comParticipacao = membros
    .map((co) => ({ co, valor: participacao(co, ano, conta).valor }))
    .filter((x): x is { co: number; valor: number } => x.valor !== null);
  const percentualExato = comParticipacao.length
    ? comParticipacao.reduce((t, x) => t + x.valor, 0) / comParticipacao.length
    : null;
  return {
    ...base,
    media_participacao_percentual: percentual(percentualExato),
    municipios_validos_participacao: comParticipacao.length,
    cobertura_participacao_percentual: cobertura(comParticipacao.length),
    municipios_considerados_participacao: comParticipacao.map((x) => x.co),
    disponibilidade_participacao: disponibilidade(grupo, comParticipacao.length, denominador),
    percentualExato,
  };
}

const diferenca = (a: number | null, b: number | null): number | null =>
  a === null || b === null ? null : a - b;

function conta(co: number, ano: number, codigo: ContaDca): ContaComparacaoGastosDto {
  const celula = celulaDca(co, ano, codigo);
  const part = participacao(co, ano, codigo);
  const {
    valorExato: regValor,
    percentualExato: regPct,
    ...regional
  } = referencia('regional', paresRegionais(co), ano, codigo);
  const {
    valorExato: sieValor,
    percentualExato: siePct,
    ...sie
  } = referencia('sie', CODIGOS_SIE, ano, codigo);
  const ehFuncao = codigo === '12';
  return {
    conta: codigo,
    classificacao: NOMES_CONTAS[codigo],
    valor_municipal_brl: reais(celula.centavos),
    estado_fonte: celula.estado,
    participacao_municipal_percentual: percentual(part.valor),
    estado_participacao: part.estado,
    data_carga: celula.estado === 'declarado' ? DATA_CARGA : null,
    url_dca:
      celula.estado === 'anexo_sem_linhas' || celula.estado === 'sem_registro'
        ? null
        : `https://apidatalake.tesouro.gov.br/ords/siconfi/tt/dca?an_exercicio=${ano}&no_anexo=DCA-Anexo+I-E&id_ente=${co}`,
    referencia_regional: regional,
    diferenca_regional_valor_brl: reais(diferenca(celula.centavos, regValor)),
    diferenca_regional_pontos_percentuais: percentual(diferenca(part.valor, regPct)),
    comparavel_regional_valor: celula.centavos !== null && regValor !== null,
    comparavel_regional_percentual: ehFuncao ? null : part.valor !== null && regPct !== null,
    referencia_sie: sie,
    diferenca_sie_valor_brl: reais(diferenca(celula.centavos, sieValor)),
    diferenca_sie_pontos_percentuais: percentual(diferenca(part.valor, siePct)),
    comparavel_sie_valor: celula.centavos !== null && sieValor !== null,
    comparavel_sie_percentual: ehFuncao ? null : part.valor !== null && siePct !== null,
  };
}

/** Simula `GET /gastos-educacao/comparacao-municipios` (BE22). */
export function gerarComparacaoMunicipiosFicticia({
  co_municipio_a,
  co_municipio_b,
  exercicio,
  estagio,
}: ParametrosComparacaoMunicipiosDto): ComparacaoMunicipalGastosResponseDto {
  if (!anoValido(exercicio)) throw erro422('Exercício fora da cobertura de 2022 a 2025.');
  if (co_municipio_a === co_municipio_b) throw erro422('Informe dois municípios diferentes.');
  if (estagio !== 'liquidada') {
    throw erro422('A prévia simulada só tem despesas liquidadas.');
  }
  const municipios = [municipio(co_municipio_a), municipio(co_municipio_b)];
  if ([co_municipio_a, co_municipio_b].includes(MUNICIPIO.breves) && exercicio === 2022) {
    throw erroWarehouse();
  }

  return {
    descricao: 'comparacao_municipal_gastos_educacao',
    data: {
      exercicio,
      estagio,
      recorte_contabil: 'exceto_intraorcamentarias',
      fonte: {
        nome: 'DCA/Siconfi',
        anexo: 'DCA-Anexo I-E',
        estagio,
        coluna: 'Despesas Liquidadas',
        recorte_contabil: 'exceto_intraorcamentarias',
        unidade: 'BRL',
      },
      universo_sie: '22 municípios do recorte auditado',
      municipios: municipios.map((m) => ({
        municipio: m,
        contas: CONTAS_DCA_DAD16.map((c) => conta(m.co_municipio, exercicio, c)),
      })),
    },
  };
}
