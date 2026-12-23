/**
 * Dados FICTÍCIOS da Análise por Escola em Gastos com Educação (FE24 #116), no formato exato do
 * contrato da BE21 (#115, `models/gastos-educacao.contrato.ts`). A função simula a rota e recebe
 * os mesmos parâmetros, então a facade troca a API por estes dados sem mudar mais nada. A tela
 * sempre avisa que são simulados.
 *
 * Como a BE21 calcula, e como estes dados imitam:
 * - despesa municipal: a mesma série fictícia da FE23 (`gerarSerieGastosFicticia`, contrato da
 *   BE20), então coincide com a consulta anual e a evolução anual simuladas;
 * - média regional: média simples, em reais, dos demais municípios do SIE da mesma Região
 *   Geográfica Imediata com valor declarado no ano (zero entra, ausência não), duas casas;
 * - índice da escola: percentual de 0 a 100; a referência é a média das demais escolas
 *   municipais do município (a selecionada fica de fora).
 *
 * Regras fixas para exercitar os estados da interface:
 * - escola fora do catálogo ou de município fora do SIE: 404 (sem vínculo elegível);
 * - INEP múltiplo de 11: escola sem índice em 2023 (`sem_dados`);
 * - INEP múltiplo de 13: escola sem vínculo em 2022 (`sem_vinculo`, referência `lacuna`);
 * - escola de referência com (INEP + ano) múltiplo de 9: sem índice no ano (par não válido);
 * - Bragança, Salinópolis, Jacundá, Altamira e Porto de Moz: região sem outro município do SIE
 *   (`sem_pares`); Gurupá: o único par (Breves) não tem valor (`sem_pares_validos`);
 * - Acará e Mocajuba: sem 2025 na DCA; Breves: falha do warehouse (503), como na FE23.
 */
import { HttpErrorResponse } from '@angular/common/http';

import {
  ComparacaoAnualEscolaDto,
  GastosEscolaResponseDto,
  ParametrosGastosEscola,
  PontoSerieGastosEducacaoDto,
  ReferenciaParesDto,
} from '../models/gastos-educacao.contrato';
import { gerarSerieGastosFicticia } from './gastos-educacao.mock';
import { paresRegionais, regiaoImediata } from './regioes-imediatas-sie.mock';

/** O que o catálogo de escolas sabe da escola consultada. */
export interface EscolaFicticiaGastos {
  codigo: number;
  nome: string;
  codigoMunicipio: number;
}

const INDICADORES = ['infraestrutura', 'acessibilidade', 'conectividade'] as const;
const CONTAS = ['12', '12.361'] as const;

const FONTE_TERRITORIAL = 'IBGE, Divisão Regional do Brasil 2017, recorte do SIE';
const FONTE_ESCOLAR = 'Censo Escolar/INEP, perfis anuais e indicadores binários de presença';
const FONTE_FINANCEIRA = {
  nome: 'DCA/Siconfi',
  anexo: 'I-E',
  estagio: 'liquidada',
  recorte_contabil: 'exceto_intraorcamentarias',
  unidade: 'BRL',
} as const;

const erroHttp = (status: number, corpo: object): HttpErrorResponse =>
  new HttpErrorResponse({ status, error: corpo });

/** Pseudoaleatório determinístico em [0, 1) a partir do recorte. */
function semente(...partes: number[]): number {
  let h = 2166136261;
  for (const parte of partes) {
    h ^= parte;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h % 10_000) / 10_000;
}

const duasCasas = (valor: number): number => Math.round(valor * 100) / 100;

/** Índice simulado de uma escola no ano, ou `null` sem informação. */
function indiceSimulado(
  coEntidade: number,
  ano: number,
  indicador: (typeof INDICADORES)[number],
): number | null {
  const k = INDICADORES.indexOf(indicador) + 1;
  const base = 25 + semente(coEntidade, k) * 60;
  const tendencia = (semente(coEntidade, k, 7) - 0.3) * 8;
  const ruido = (semente(coEntidade, k, ano) - 0.5) * 6;
  return duasCasas(Math.min(100, Math.max(0, base + tendencia * (ano - 2022) + ruido)));
}

function indiceDaEscola(
  coEntidade: number,
  ano: number,
  indicador: (typeof INDICADORES)[number],
): number | null {
  if (coEntidade % 11 === 0 && ano === 2023) return null;
  return indiceSimulado(coEntidade, ano, indicador);
}

function indiceDoPar(
  coEntidade: number,
  ano: number,
  indicador: (typeof INDICADORES)[number],
): number | null {
  if ((coEntidade + ano) % 9 === 0) return null;
  return indiceSimulado(coEntidade, ano, indicador);
}

/** Média dos pares válidos, como `_referencia` da BE21 (duas casas, meio para cima). */
function referencia(
  valores: readonly (number | null)[] | null,
  unidade: 'BRL' | '%',
): { dto: ReferenciaParesDto; validos: number[] } {
  if (valores === null) {
    return {
      dto: {
        media: null,
        unidade,
        disponibilidade: 'lacuna',
        pares_validos: 0,
        pares_elegiveis: null,
      },
      validos: [],
    };
  }
  const validos = valores
    .map((v, i) => ({ v, i }))
    .filter((x): x is { v: number; i: number } => x.v !== null);
  if (!validos.length) {
    return {
      dto: {
        media: null,
        unidade,
        disponibilidade: valores.length ? 'sem_pares_validos' : 'sem_pares',
        pares_validos: 0,
        pares_elegiveis: valores.length,
      },
      validos: [],
    };
  }
  // Em centavos, para a média em reais não acumular erro de ponto flutuante.
  const centavos = validos.reduce((soma, x) => soma + Math.round(x.v * 100), 0);
  return {
    dto: {
      media: (Math.round(centavos / validos.length) / 100).toFixed(2),
      unidade,
      disponibilidade: 'disponivel',
      pares_validos: validos.length,
      pares_elegiveis: valores.length,
    },
    validos: validos.map((x) => x.i),
  };
}

/** Despesa declarada por ano de um município par; falha da fonte vira ausência. */
function valoresDoPar(
  coMunicipio: number,
  params: ParametrosGastosEscola,
): Map<number, number | null> {
  try {
    const serie = gerarSerieGastosFicticia({
      co_municipio: coMunicipio,
      ano_inicio: params.ano_inicio,
      ano_fim: params.ano_fim,
      conta: params.conta,
    });
    return new Map(
      serie.data.pontos.map((p) => [
        p.ano,
        p.disponibilidade === 'declarado' && p.valor !== null ? Number(p.valor) : null,
      ]),
    );
  } catch {
    return new Map();
  }
}

/**
 * Simula `GET /gastos-educacao/escolas/{co_entidade}/comparacao` (BE21). `escola` vem do
 * catálogo; `escolasDoMunicipio` são os códigos INEP das escolas municipais do município.
 */
export function gerarGastosEscolaFicticio(
  params: ParametrosGastosEscola,
  escola: EscolaFicticiaGastos | undefined,
  escolasDoMunicipio: readonly number[],
): GastosEscolaResponseDto {
  const { co_entidade, ano_inicio, ano_fim, conta, indicador } = params;
  const intervaloValido =
    Number.isInteger(ano_inicio) &&
    Number.isInteger(ano_fim) &&
    ano_inicio >= 2022 &&
    ano_fim <= 2025 &&
    ano_fim > ano_inicio;
  if (
    !intervaloValido ||
    !(CONTAS as readonly string[]).includes(conta) ||
    !(INDICADORES as readonly string[]).includes(indicador)
  ) {
    throw erroHttp(422, { detail: 'Selecione pelo menos dois exercícios em ordem crescente.' });
  }
  const regiao = escola ? regiaoImediata(escola.codigoMunicipio) : null;
  if (!escola || escola.codigo !== co_entidade || regiao === null) {
    throw erroHttp(404, { code: 'not_found', message: 'Escola sem vínculo elegível no período.' });
  }

  // Breves (503) e parâmetros inválidos falham aqui, como a série da BE20 falharia no back.
  const serie = gerarSerieGastosFicticia({
    co_municipio: escola.codigoMunicipio,
    ano_inicio,
    ano_fim,
    conta,
  }).data;
  const pares = paresRegionais(escola.codigoMunicipio);
  const valoresRegionais = pares.map((co) => valoresDoPar(co, params));
  const demaisEscolas = escolasDoMunicipio.filter((co) => co !== co_entidade);

  const pontos: ComparacaoAnualEscolaDto[] = serie.pontos.map(
    (gasto: PontoSerieGastosEducacaoDto) => {
      const ano = gasto.ano;
      const vinculo = !(co_entidade % 13 === 0 && ano === 2022);
      const regional = referencia(
        valoresRegionais.map((valores) => valores.get(ano) ?? null),
        'BRL',
      );
      const rede = referencia(
        vinculo ? demaisEscolas.map((co) => indiceDoPar(co, ano, indicador)) : null,
        '%',
      );
      const indice = vinculo ? indiceDaEscola(co_entidade, ano, indicador) : null;
      return {
        gasto_municipal: gasto,
        referencia_regional: regional.dto,
        municipios_com_dados: regional.validos.map((i) => pares[i]),
        indicador_escola_percentual: indice === null ? null : indice.toFixed(2),
        situacao_escola: !vinculo ? 'sem_vinculo' : indice === null ? 'sem_dados' : 'disponivel',
        referencia_escolas: rede.dto,
        comparavel: indice !== null && gasto.valor !== null,
      };
    },
  );

  return {
    descricao: 'gastos_educacao_escola',
    data: {
      filtros: { co_entidade, ano_inicio, ano_fim, conta, indicador },
      no_entidade: escola.nome,
      municipio: serie.municipio,
      regiao_imediata: regiao,
      fonte_territorial: FONTE_TERRITORIAL,
      fonte_escolar: FONTE_ESCOLAR,
      fonte_financeira: serie.fonte ?? FONTE_FINANCEIRA,
      pontos,
    },
  };
}
