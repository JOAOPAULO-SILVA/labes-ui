/**
 * Dados FICTÍCIOS da Análise por Escola em Gastos com Educação (FE24 #116), no formato exato do
 * contrato da BE21 (#115, `models/gastos-educacao.contrato.ts`). As funções simulam as duas rotas
 * e recebem os mesmos parâmetros, então a facade troca a API por estes dados sem mudar mais nada.
 * Só entram em uso com `gastosEscolaFicticia` ligado, e a tela sempre avisa que são simulados.
 *
 * Como a BE21 calcula, e como estes dados imitam:
 * - despesa municipal: a mesma série fictícia da FE23 (`gerarSerieGastosFicticia`, contrato da
 *   BE20), então coincide com a consulta anual e a evolução anual simuladas;
 * - média regional: média simples, em reais, dos demais municípios do SIE da mesma Região
 *   Geográfica Imediata com valor declarado no ano (zero entra, ausência não), duas casas;
 * - indicador da escola: `100 × positivos / válidos` entre os itens binários do painel
 *   (17 em infraestrutura, 10 em acessibilidade e 13 em conectividade, como na BE21); a
 *   referência é a média das demais escolas municipais com vínculo no ano.
 *
 * Regras fixas para exercitar os estados da interface:
 * - município fora do SIE: 404 na lista de escolas; escola fora da lista: 404 na comparação;
 * - INEP múltiplo de 11: escola sem medição em 2023 (`sem_dados`);
 * - INEP múltiplo de 13: escola sem vínculo em 2022 (`sem_vinculo`, referência `lacuna`);
 * - (INEP + ano + painel) múltiplo de 7: um item sem resposta válida (cobertura parcial);
 * - escola de referência com (INEP + ano) múltiplo de 9: sem medição no ano (par não válido);
 * - Bragança, Salinópolis, Jacundá, Altamira e Porto de Moz: região sem outro município do SIE
 *   (`sem_pares`); Gurupá: o único par (Breves) não tem valor (`sem_pares_validos`);
 * - Acará e Mocajuba: 2025 com anexo sem linhas; Breves: falha do warehouse (503), como na FE23.
 */
import { HttpErrorResponse } from '@angular/common/http';

import {
  CoberturaIndicadorDto,
  ComparacaoAnualEscolaDto,
  EscolasElegiveisResponseDto,
  GastosEscolaResponseDto,
  ParametrosEscolasElegiveis,
  ParametrosGastosEscola,
  PontoSerieGastosEducacaoDto,
  ReferenciaParesDto,
} from '../models/gastos-educacao.contrato';
import { gerarSerieGastosFicticia } from './gastos-educacao.mock';
import { paresRegionais, regiaoImediata } from './regioes-imediatas-sie.mock';

/** O que o catálogo de escolas sabe da escola. */
export interface EscolaFicticiaGastos {
  codigo: number;
  nome: string;
  codigoMunicipio: number;
}

const INDICADORES = ['infraestrutura', 'acessibilidade', 'conectividade'] as const;
type Indicador = (typeof INDICADORES)[number];
const CONTAS = ['12', '12.361'] as const;

/** Itens binários previstos por painel, como em `gastos_escola_repository.py` da BE21. */
const ITENS: Readonly<Record<Indicador, number>> = {
  infraestrutura: 17,
  acessibilidade: 10,
  conectividade: 13,
};

const FONTE_TERRITORIAL = 'IBGE, Divisão Regional do Brasil 2017, recorte do SIE';
/** Mesmo texto da BE21: o painel e o número de itens do indicador. */
const fonteEscolar = (indicador: Indicador): string =>
  `Censo Escolar/INEP, ${indicador}. Percentual de respostas positivas entre respostas 0 ou 1, com pesos iguais (${ITENS[indicador]} itens).`;
const FONTE_FINANCEIRA = {
  nome: 'DCA/Siconfi',
  anexo: 'I-E',
  estagio: 'liquidada',
  recorte_contabil: 'exceto_intraorcamentarias',
  unidade: 'BRL',
} as const;

const MENSAGEM_PERIODO = 'Selecione pelo menos dois exercícios em ordem crescente.';

const erroHttp = (status: number, corpo: object): HttpErrorResponse =>
  new HttpErrorResponse({ status, error: corpo });

const periodoValido = (inicio: number, fim: number): boolean =>
  Number.isInteger(inicio) &&
  Number.isInteger(fim) &&
  inicio >= 2022 &&
  fim <= 2025 &&
  fim > inicio;

const anosDoPeriodo = (inicio: number, fim: number): number[] =>
  Array.from({ length: fim - inicio + 1 }, (_, i) => inicio + i);

/** Vínculo elegível (rede municipal com Ensino Fundamental) da escola no ano. */
const temVinculo = (coEntidade: number, ano: number): boolean =>
  !(coEntidade % 13 === 0 && ano === 2022);

/** Pseudoaleatório determinístico em [0, 1) a partir do recorte. */
function semente(...partes: number[]): number {
  let h = 2166136261;
  for (const parte of partes) {
    h ^= parte;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h % 10_000) / 10_000;
}

/** Respostas simuladas de uma escola no ano: fração de positivos estável, com leve tendência. */
function respostasSimuladas(
  coEntidade: number,
  ano: number,
  indicador: Indicador,
): CoberturaIndicadorDto {
  const k = INDICADORES.indexOf(indicador) + 1;
  const total = ITENS[indicador];
  const validos = (coEntidade + ano + k) % 7 === 0 ? total - 1 : total;
  const base = 0.25 + semente(coEntidade, k) * 0.6;
  const tendencia = (semente(coEntidade, k, 7) - 0.3) * 0.08;
  const ruido = (semente(coEntidade, k, ano) - 0.5) * 0.06;
  const fracao = Math.min(1, Math.max(0, base + tendencia * (ano - 2022) + ruido));
  return { positivos: Math.round(fracao * validos), validos, total };
}

/** `100 × positivos / válidos`, duas casas, meio para cima. */
const percentual = (c: CoberturaIndicadorDto): number =>
  Math.round((10_000 * c.positivos) / c.validos) / 100;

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
 * Simula `GET /gastos-educacao/municipios/{co_municipio}/escolas` (BE21): as escolas municipais
 * do catálogo com vínculo elegível em pelo menos um ano do período.
 */
export function gerarEscolasElegiveisFicticias(
  { co_municipio, ano_inicio, ano_fim }: ParametrosEscolasElegiveis,
  escolasDoMunicipio: readonly EscolaFicticiaGastos[],
): EscolasElegiveisResponseDto {
  if (!periodoValido(ano_inicio, ano_fim)) throw erroHttp(422, { detail: MENSAGEM_PERIODO });
  if (regiaoImediata(co_municipio) === null) {
    throw erroHttp(404, { code: 'not_found', message: 'Município fora do recorte do SIE.' });
  }
  const anos = anosDoPeriodo(ano_inicio, ano_fim);
  return {
    descricao: 'escolas_elegiveis',
    data: escolasDoMunicipio
      .filter((e) => e.codigoMunicipio === co_municipio)
      .map((e) => ({
        co_entidade: e.codigo,
        no_entidade: e.nome,
        anos_elegiveis: anos.filter((ano) => temVinculo(e.codigo, ano)),
      }))
      .filter((e) => e.anos_elegiveis.length > 0),
  };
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
  if (
    !periodoValido(ano_inicio, ano_fim) ||
    !(CONTAS as readonly string[]).includes(conta) ||
    !(INDICADORES as readonly string[]).includes(indicador)
  ) {
    throw erroHttp(422, { detail: MENSAGEM_PERIODO });
  }
  const regiao = escola ? regiaoImediata(escola.codigoMunicipio) : null;
  if (!escola || escola.codigo !== co_entidade || regiao === null) {
    throw erroHttp(404, { code: 'not_found', message: 'Escola sem vínculo elegível no período.' });
  }

  // Breves (503) falha aqui, como a série da BE20 falharia no back.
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
      const vinculo = temVinculo(co_entidade, ano);
      const regional = referencia(
        valoresRegionais.map((valores) => valores.get(ano) ?? null),
        'BRL',
      );
      const rede = referencia(
        vinculo
          ? demaisEscolas
              .filter((co) => temVinculo(co, ano))
              .map((co) =>
                (co + ano) % 9 === 0 ? null : percentual(respostasSimuladas(co, ano, indicador)),
              )
          : null,
        '%',
      );
      const medido = vinculo && !(co_entidade % 11 === 0 && ano === 2023);
      const cobertura = medido ? respostasSimuladas(co_entidade, ano, indicador) : null;
      const indice = cobertura ? percentual(cobertura) : null;
      return {
        gasto_municipal: gasto,
        referencia_regional: regional.dto,
        municipios_com_dados: regional.validos.map((i) => pares[i]),
        // Como a BE21, o índice chega como decimal sem zeros à direita ("52.94", "0").
        indicador_escola_percentual: indice === null ? null : String(indice),
        cobertura_indicador: cobertura,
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
      fonte_escolar: fonteEscolar(indicador),
      fonte_financeira: serie.fonte ?? FONTE_FINANCEIRA,
      pontos,
    },
  };
}
