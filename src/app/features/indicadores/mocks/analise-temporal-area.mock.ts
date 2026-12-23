/**
 * Dados FICTÍCIOS da análise temporal de acessibilidade e conectividade (escola × município e
 * visão Município), enquanto a API só tem essas rotas para infraestrutura (BE13/BE15).
 *
 * Os valores saem já no formato dos models, porque não há contrato das duas áreas: os DTOs
 * gerados da BE13/BE15 fixam os 17 indicadores de infraestrutura. As regras de cálculo são as
 * da infraestrutura (sim = 1, não = 0, sem informação fora do cálculo, mesmo peso, referência
 * municipal sem a escola selecionada). Tudo é determinístico (mesmo recorte, mesmo valor) e
 * cobre os estados das telas:
 * - escola com INEP múltiplo de 11: lacuna em 2024 (sem registro no Censo);
 * - escola com INEP múltiplo de 13: indicadores com pouca informação (cobertura < 60%);
 * - rede "Federal": sem escolas de referência (sem pares) e, na visão Município, denominador zero;
 * - município com código múltiplo de 7: 2023 sem informação na visão Município;
 * - Breves: falha de consulta (503) na escola e no município;
 * - Cametá: nenhuma escola com elevador (acessibilidade) ou tablet para alunos (conectividade),
 *   o zero declarado, que não é ausência de resposta.
 *
 * A comparação da escola aceita `indicadores` (FE27, FE29), como a visão Município: o índice e
 * a referência passam a considerar só os indicadores escolhidos.
 */
import { HttpErrorResponse } from '@angular/common/http';

import {
  ComparacaoEscolaMunicipioModel,
  ComposicaoMunicipalIndicadorModel,
  EscolaBuscaModel,
  IndicadorAnoMunicipioModel,
  PontoComparacaoMunicipioModel,
  PontoMunicipioModel,
  RecorteMunicipioModel,
  RecorteTemporalModel,
  VisaoTemporalMunicipioModel,
} from '../models/infraestrutura.models';

export interface ParametrosMockAreaTemporal {
  /** Ex.: `acessibilidade`; entra na versão da metodologia. */
  area: string;
  indicadores: readonly string[];
  /** Diferencia os valores entre as áreas. */
  semente: number;
}

const LIMIAR_COBERTURA = 60;

/** Casos simulados para conferir os estados das telas (ver o comentário do arquivo). */
const MUNICIPIO_COM_FALHA = 1501808; // Breves
const MUNICIPIO_COM_ZERO = 1502103; // Cametá
const INDICADORES_ZERADOS: ReadonlySet<string> = new Set([
  'in_acessibilidade_elevador',
  'in_tablet_aluno',
]);
const zerado = (coMunicipio: number, indicador: string): boolean =>
  coMunicipio === MUNICIPIO_COM_ZERO && INDICADORES_ZERADOS.has(indicador);

/** Pseudoaleatório determinístico em [0, 1). */
function aleatorio(...partes: number[]): number {
  let h = 2166136261;
  for (const parte of partes) {
    h ^= parte;
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= h >>> 13;
  h = Math.imul(h, 2246822507) >>> 0;
  return (h % 100_000) / 100_000;
}

/** Código numérico estável de um indicador (para a semente). */
const codigoTexto = (texto: string): number =>
  [...texto].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

const arredondar = (v: number): number => Math.round(v * 100) / 100;
const percentual = (parte: number, total: number): number | null =>
  total > 0 ? arredondar((100 * parte) / total) : null;

function anosDoRecorte(inicio: number, fim: number): number[] {
  const anos: number[] = [];
  for (let ano = inicio; ano <= fim; ano++) anos.push(ano);
  return anos;
}

const erroHttp = (status: number, code: string, message: string): HttpErrorResponse =>
  new HttpErrorResponse({ status, error: { code, message } });

const falhaSimulada = (): HttpErrorResponse =>
  erroHttp(503, 'warehouse_unavailable', 'Falha simulada: serviço de dados indisponível.');

/** Escolas de referência do município no ano (sem a escola selecionada). */
function quantidadeEscolas(semente: number, coMunicipio: number, ano: number, redes: string[]) {
  if (redes.length === 1 && redes[0] === 'Federal') return 0;
  const base = 8 + Math.floor(aleatorio(semente, coMunicipio) * 60);
  const fator = redes.length ? 0.35 * redes.length : 1;
  return Math.max(
    0,
    Math.round(base * fator * (0.95 + aleatorio(semente, coMunicipio, ano) * 0.1)),
  );
}

/** Probabilidade de "sim" de um indicador no município, crescendo um pouco a cada ano. */
function chanceMunicipal(semente: number, coMunicipio: number, indicador: string, ano: number) {
  const base = 0.15 + aleatorio(semente, coMunicipio, codigoTexto(indicador)) * 0.6;
  return Math.min(0.97, base + (ano - 2022) * 0.03);
}

function composicaoMunicipal(
  p: ParametrosMockAreaTemporal,
  coMunicipio: number,
  ano: number,
  escolas: number,
): Record<string, ComposicaoMunicipalIndicadorModel> {
  return Object.fromEntries(
    p.indicadores.map((indicador) => {
      const r = aleatorio(p.semente, coMunicipio, ano, codigoTexto(indicador), 7);
      const semDados = Math.round(escolas * r * 0.15);
      const validos = escolas - semDados;
      const presentes = zerado(coMunicipio, indicador)
        ? 0
        : Math.round(validos * chanceMunicipal(p.semente, coMunicipio, indicador, ano));
      return [
        indicador,
        {
          quantidade_presentes: presentes,
          quantidade_validos: validos,
          quantidade_sem_dados: semDados,
          quantidade_escolas_referencia: escolas,
          percentual_presentes: percentual(presentes, validos),
          cobertura_percentual: percentual(validos, escolas),
        },
      ];
    }),
  );
}

/** Média municipal: média dos percentuais dos indicadores com informação (aproximação). */
function mediaDosIndicadores(composicao: Record<string, { percentual_presentes: number | null }>) {
  const valores = Object.values(composicao)
    .map((c) => c.percentual_presentes)
    .filter((v): v is number => v !== null);
  return valores.length ? arredondar(valores.reduce((a, b) => a + b, 0) / valores.length) : null;
}

/** Simula a comparação escola × média das demais escolas do município (formato da BE13). */
export function gerarComparacaoAreaFicticia(
  area: ParametrosMockAreaTemporal,
  escola: EscolaBuscaModel,
  recorte: RecorteTemporalModel & { indicadores?: readonly string[] },
): ComparacaoEscolaMunicipioModel {
  if (escola.codigoMunicipio === null || !escola.municipio) {
    throw erroHttp(404, 'not_found', 'Escola sem município de referência no recorte do SIE.');
  }
  if (escola.codigoMunicipio === MUNICIPIO_COM_FALHA) throw falhaSimulada();
  // Sem `indicadores`, todos os da área; com eles, só os escolhidos (na ordem da área).
  const escolhidos = recorte.indicadores;
  const p = escolhidos?.length
    ? { ...area, indicadores: area.indicadores.filter((i) => escolhidos.includes(i)) }
    : area;
  if (!p.indicadores.length) {
    throw erroHttp(422, 'validation_error', 'Nenhum indicador válido para a área.');
  }
  const co = escola.co_entidade;
  const municipio = { co_municipio: escola.codigoMunicipio, no_municipio: escola.municipio };
  const anos = anosDoRecorte(recorte.ano_inicio, recorte.ano_fim);
  const total = p.indicadores.length;
  const poucaInformacao = co % 13 === 0;

  const serie = anos.map((ano): PontoComparacaoMunicipioModel => {
    if (co % 11 === 0 && ano === 2024) {
      return {
        ano,
        situacao: 'escola_sem_dados',
        indice_escola_percentual: null,
        media_municipal_percentual: null,
        diferenca_pontos_percentuais: null,
        quantidade_indicadores_presentes: 0,
        quantidade_indicadores_validos: 0,
        total_indicadores: total,
        cobertura_indicadores_percentual: null,
        quantidade_pares_validos: 0,
        denominador_pares: 0,
        cobertura_pares_percentual: null,
        municipio_referencia: null,
        registro_historico_disponivel: false,
        cobertura_indicadores_reduzida: false,
        composicao_escola: Object.fromEntries(p.indicadores.map((i) => [i, null])),
        composicao_municipal: null,
      };
    }

    const composicaoEscola = Object.fromEntries(
      p.indicadores.map((indicador): [string, 0 | 1 | null] => {
        const id = codigoTexto(indicador);
        const semInformacao =
          aleatorio(p.semente, co, ano, id, 3) < (poucaInformacao ? 0.55 : 0.06);
        if (semInformacao) return [indicador, null];
        if (zerado(municipio.co_municipio, indicador)) return [indicador, 0];
        // A escola tende a seguir o município, com um viés próprio.
        const chance =
          chanceMunicipal(p.semente, municipio.co_municipio, indicador, ano) +
          (aleatorio(p.semente, co) - 0.5) * 0.5;
        return [indicador, aleatorio(p.semente, co, ano, id) < chance ? 1 : 0];
      }),
    );
    const valores = Object.values(composicaoEscola);
    const validos = valores.filter((v) => v !== null).length;
    const presentes = valores.filter((v) => v === 1).length;
    const indiceEscola = percentual(presentes, validos);
    const cobertura = percentual(validos, total);

    const pares = quantidadeEscolas(p.semente, municipio.co_municipio, ano, recorte.rede_ensino);
    const composicaoMun =
      pares > 0 ? composicaoMunicipal(p, municipio.co_municipio, ano, pares) : null;
    const media = composicaoMun ? mediaDosIndicadores(composicaoMun) : null;
    const paresValidos = composicaoMun
      ? Math.max(...Object.values(composicaoMun).map((c) => c.quantidade_validos))
      : 0;

    return {
      ano,
      situacao:
        validos === 0 ? 'escola_sem_dados' : pares === 0 ? 'sem_pares_municipio' : 'disponivel',
      indice_escola_percentual: indiceEscola,
      media_municipal_percentual: media,
      diferenca_pontos_percentuais:
        indiceEscola !== null && media !== null ? arredondar(indiceEscola - media) : null,
      quantidade_indicadores_presentes: presentes,
      quantidade_indicadores_validos: validos,
      total_indicadores: total,
      cobertura_indicadores_percentual: cobertura,
      quantidade_pares_validos: paresValidos,
      denominador_pares: pares,
      cobertura_pares_percentual: percentual(paresValidos, pares),
      municipio_referencia: municipio,
      registro_historico_disponivel: true,
      cobertura_indicadores_reduzida: cobertura !== null && cobertura < LIMIAR_COBERTURA,
      composicao_escola: composicaoEscola,
      composicao_municipal: composicaoMun,
    };
  });

  return {
    filtros: {
      rede_ensino: [...recorte.rede_ensino],
      ano_inicio: recorte.ano_inicio,
      ano_fim: recorte.ano_fim,
    },
    escola: { co_entidade: co, no_entidade: escola.nome },
    municipio,
    metodologia: {
      versao: `${p.area}-v1-provisoria-ficticia`,
      homologada: false,
      anos,
      indicadores: [...p.indicadores],
      total_indicadores: total,
      cobertura_minima_percentual: null,
      observacao: 'Dados fictícios no formato da comparação de infraestrutura (BE13).',
      avisos: ['Valores simulados: a API ainda não tem esta rota para a área.'],
    },
    serie,
  };
}

/** Simula a série da cobertura média da rede municipal (formato da BE15). */
export function gerarVisaoMunicipioAreaFicticia(
  p: ParametrosMockAreaTemporal,
  municipio: { co_municipio: number; no_municipio: string },
  recorte: RecorteMunicipioModel,
): VisaoTemporalMunicipioModel {
  const co = municipio.co_municipio;
  if (co === MUNICIPIO_COM_FALHA) throw falhaSimulada();
  const redes = recorte.rede_ensino;
  const indicadores = recorte.indicadores.filter((i) => p.indicadores.includes(i));

  const serie = anosDoRecorte(recorte.ano_inicio, recorte.ano_fim).map(
    (ano): PontoMunicipioModel => {
      const escolas = quantidadeEscolas(p.semente, co, ano, redes);
      if (escolas === 0) {
        return {
          ano,
          situacao: 'denominador_zero',
          cobertura_media_percentual: null,
          quantidade_escolas: 0,
          quantidade_escolas_com_informacao: 0,
          quantidade_escolas_sem_dados: 0,
          indicadores: {},
        };
      }
      if (co % 7 === 0 && ano === 2023) {
        return {
          ano,
          situacao: 'sem_dados',
          cobertura_media_percentual: null,
          quantidade_escolas: escolas,
          quantidade_escolas_com_informacao: 0,
          quantidade_escolas_sem_dados: escolas,
          indicadores: {},
        };
      }
      const composicao = composicaoMunicipal({ ...p, indicadores }, co, ano, escolas);
      const porIndicador: Record<string, IndicadorAnoMunicipioModel> = Object.fromEntries(
        Object.entries(composicao).map(([chave, c]) => [
          chave,
          {
            quantidade_presentes: c.quantidade_presentes,
            quantidade_validos: c.quantidade_validos,
            quantidade_sem_dados: c.quantidade_sem_dados,
            percentual_presentes: c.percentual_presentes,
            cobertura_percentual: c.cobertura_percentual,
          },
        ]),
      );
      const semDados = Math.round(escolas * aleatorio(p.semente, co, ano, 99) * 0.1);
      return {
        ano,
        situacao: 'com_dados',
        cobertura_media_percentual: mediaDosIndicadores(composicao),
        quantidade_escolas: escolas,
        quantidade_escolas_com_informacao: escolas - semDados,
        quantidade_escolas_sem_dados: semDados,
        indicadores: porIndicador,
      };
    },
  );

  return {
    filtros: { ...recorte, rede_ensino: [...redes], indicadores },
    municipio,
    metodologia: {
      versao: `${p.area}-municipio-v1-provisoria-ficticia`,
      homologada: false,
      formula: 'media_simples_indices_escolares',
      avisos: ['Valores simulados: a API ainda não tem esta rota para a área.'],
    },
    serie,
  };
}
