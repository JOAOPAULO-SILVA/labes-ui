/**
 * Dados FICTÍCIOS da distorção idade-série, no formato da proposta de contrato
 * (`docs/contratos/distorcao-idade-serie.md`). Servem só para construir e testar as telas
 * enquanto a BE16/BE17 não existem; a tela sempre avisa que os valores são simulados.
 *
 * Municípios e códigos IBGE são os reais do SIE; as taxas são inventadas de forma
 * determinística (o mesmo recorte devolve sempre os mesmos valores). Regras fixas para
 * exercitar os estados da interface:
 * - Federal na zona rural: combinação inexistente, série inteira `sem_registro`;
 * - rede Municipal no Ensino Médio: `sem_registro`;
 * - 4ª série do Ensino Médio fora das redes Federal e Estadual: `nao_informado` ("--");
 * - Abaetetuba (1500107), Ensino Médio em 2023: `nao_informado` (lacuna no meio da série);
 * - 1º ano do Fundamental nas redes Federal e Privada: 0,0 (zero real, não ausência).
 * Também simula os erros da API: município fora do recorte (404) e recorte inválido (422).
 */
import { HttpErrorResponse } from '@angular/common/http';

import { IndicadorTdi } from '../../../core/api/models/indicador-tdi';
import { TaxaTdi } from '../../../core/api/models/taxa-tdi';
import { VisaoGeralTdiResponse } from '../../../core/api/models/visao-geral-tdi-response';
import {
  ANOS_DISTORCAO_PADRAO,
  CATALOGO_INDICADORES_DISTORCAO,
  DEPENDENCIAS_DISTORCAO,
  DependenciaDistorcao,
  LOCALIZACOES_DISTORCAO,
  LocalizacaoDistorcao,
} from '../models/distorcao-idade-serie.models';
import {
  EstadoTaxaDistorcaoDto,
  FiltrosDistorcaoResponseDto,
  FonteDistorcaoDto,
  MetodologiaDistorcaoDto,
  MunicipioDistorcaoDto,
  ParametrosSerieDistorcaoDto,
  PontoDistorcaoDto,
  SerieTemporalDistorcaoResponseDto,
  VariacaoDistorcaoDto,
} from '../models/distorcao-idade-serie.api';
import { diferencaEmPontos } from '../utils/distorcao-idade-serie';

/** Os 22 municípios do SIE (`public/assets/geojson/municipios_pibid.geojson`). */
export const MUNICIPIOS_SIE: readonly MunicipioDistorcaoDto[] = [
  { co_municipio: 1500107, no_municipio: 'Abaetetuba' },
  { co_municipio: 1500206, no_municipio: 'Acará' },
  { co_municipio: 1500602, no_municipio: 'Altamira' },
  { co_municipio: 1500800, no_municipio: 'Ananindeua' },
  { co_municipio: 1501204, no_municipio: 'Baião' },
  { co_municipio: 1501402, no_municipio: 'Belém' },
  { co_municipio: 1501709, no_municipio: 'Bragança' },
  { co_municipio: 1501808, no_municipio: 'Breves' },
  { co_municipio: 1502103, no_municipio: 'Cametá' },
  { co_municipio: 1502400, no_municipio: 'Castanhal' },
  { co_municipio: 1502905, no_municipio: 'Curuçá' },
  { co_municipio: 1503101, no_municipio: 'Gurupá' },
  { co_municipio: 1503309, no_municipio: 'Igarapé-Miri' },
  { co_municipio: 1503804, no_municipio: 'Jacundá' },
  { co_municipio: 1504000, no_municipio: 'Limoeiro do Ajuru' },
  { co_municipio: 1504604, no_municipio: 'Mocajuba' },
  { co_municipio: 1505205, no_municipio: 'Oeiras do Pará' },
  { co_municipio: 1505908, no_municipio: 'Porto de Moz' },
  { co_municipio: 1506203, no_municipio: 'Salinópolis' },
  { co_municipio: 1507102, no_municipio: 'São Caetano de Odivelas' },
  { co_municipio: 1508001, no_municipio: 'Tomé-Açu' },
  { co_municipio: 1508100, no_municipio: 'Tucuruí' },
];

export const FONTE_FICTICIA: FonteDistorcaoDto = {
  nome: 'Dados fictícios no formato da proposta de contrato (BE16/BE17) — não são taxas do INEP',
  url: null,
  anos_referencia: [...ANOS_DISTORCAO_PADRAO],
  data_carga: null,
};

export const METODOLOGIA_FICTICIA: MetodologiaDistorcaoDto = {
  versao: 'distorcao-idade-serie-v0-ficticia',
  homologada: false,
  definicao:
    'Percentual de alunos com idade dois anos ou mais acima da recomendada para a série que cursam.',
  precisao_casas_decimais: 1,
  avisos: ['Valores simulados para desenvolver a interface; não usar em análises.'],
};

const ABAETETUBA = 1500107;

/** Taxa de referência de cada medida (valores inventados, só para dar forma às séries). */
const BASE_INDICADOR: Readonly<Record<string, number>> = {
  fundamental_total: 22,
  fundamental_anos_iniciais: 13,
  fundamental_anos_finais: 31,
  fundamental_1_ano: 3,
  fundamental_2_ano: 7,
  fundamental_3_ano: 13,
  fundamental_4_ano: 16,
  fundamental_5_ano: 18,
  fundamental_6_ano: 28,
  fundamental_7_ano: 31,
  fundamental_8_ano: 32,
  fundamental_9_ano: 30,
  medio_total: 34,
  medio_1_serie: 39,
  medio_2_serie: 34,
  medio_3_serie: 29,
  medio_4_serie: 22,
};

const FATOR_DEPENDENCIA: Readonly<Record<DependenciaDistorcao, number>> = {
  Total: 1,
  Pública: 1.08,
  Federal: 0.3,
  Estadual: 1.2,
  Municipal: 1.05,
  Privada: 0.25,
};

const FATOR_LOCALIZACAO: Readonly<Record<LocalizacaoDistorcao, number>> = {
  Total: 1,
  Urbana: 0.9,
  Rural: 1.3,
};

/** Número em [0, 1) derivado da semente (FNV-1a), para valores estáveis entre execuções. */
function aleatorio(semente: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < semente.length; i++) {
    h ^= semente.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) / 0x100000000;
}

function erroHttp(status: number, code: string, message: string): HttpErrorResponse {
  return new HttpErrorResponse({ status, statusText: code, error: { code, message } });
}

function estadoFixo(
  coMunicipio: number,
  dependencia: DependenciaDistorcao,
  localizacao: LocalizacaoDistorcao,
  indicador: string,
  ano: number,
): EstadoTaxaDistorcaoDto | null {
  const medio = indicador.startsWith('medio');
  if (dependencia === 'Federal' && localizacao === 'Rural') return 'sem_registro';
  if (dependencia === 'Municipal' && medio) return 'sem_registro';
  if (indicador === 'medio_4_serie' && dependencia !== 'Federal' && dependencia !== 'Estadual') {
    return 'nao_informado';
  }
  if (coMunicipio === ABAETETUBA && medio && ano === 2023) return 'nao_informado';
  return null;
}

function taxaFicticia(
  coMunicipio: number,
  dependencia: DependenciaDistorcao,
  localizacao: LocalizacaoDistorcao,
  indicador: string,
  ano: number,
): number {
  if (
    indicador === 'fundamental_1_ano' &&
    (dependencia === 'Federal' || dependencia === 'Privada')
  ) {
    return 0;
  }
  const fatorMunicipio = 0.75 + aleatorio(`${coMunicipio}|${indicador}`) * 0.6;
  // Em ~1 de cada 5 municípios a distorção sobe com o tempo, para exercitar "aumento".
  const sobe = aleatorio(`${coMunicipio}|${dependencia}|sentido`) < 0.2;
  const ritmo = 0.4 + aleatorio(`${coMunicipio}|${dependencia}|ritmo`) * 1.4;
  const tendencia = (sobe ? 1 : -1) * ritmo * (ano - ANOS_DISTORCAO_PADRAO[0]);
  const ruido =
    (aleatorio(`${coMunicipio}|${dependencia}|${localizacao}|${indicador}|${ano}`) - 0.5) * 2.4;
  const valor =
    (BASE_INDICADOR[indicador] ?? 20) *
      fatorMunicipio *
      FATOR_DEPENDENCIA[dependencia] *
      FATOR_LOCALIZACAO[localizacao] +
    tendencia +
    ruido;
  return Math.round(Math.min(90, Math.max(0.5, valor)) * 10) / 10;
}

function variacaoDosExtremos(pontos: readonly PontoDistorcaoDto[]): VariacaoDistorcaoDto {
  const inicial = pontos[0];
  const final = pontos[pontos.length - 1];
  const temInicial = inicial.taxa_percentual !== null;
  const temFinal = final.taxa_percentual !== null;
  const motivo =
    temInicial && temFinal
      ? null
      : !temInicial && !temFinal
        ? 'ambas_indisponiveis'
        : temInicial
          ? 'taxa_final_indisponivel'
          : 'taxa_inicial_indisponivel';
  return {
    ano_inicial: inicial.ano,
    taxa_inicial: inicial.taxa_percentual,
    ano_final: final.ano,
    taxa_final: final.taxa_percentual,
    pontos_percentuais:
      motivo === null ? diferencaEmPontos(final.taxa_percentual!, inicial.taxa_percentual!) : null,
    situacao: motivo === null ? 'calculada' : 'indisponivel',
    motivo,
  };
}

/** `GET /distorcao-idade-serie/filtros` simulado. */
export function gerarFiltrosFicticios(): FiltrosDistorcaoResponseDto {
  return {
    descricao: 'filtros_distorcao_idade_serie',
    data: {
      municipios: [...MUNICIPIOS_SIE],
      anos: [...ANOS_DISTORCAO_PADRAO],
      dependencias: [...DEPENDENCIAS_DISTORCAO],
      localizacoes: [...LOCALIZACOES_DISTORCAO],
      indicadores: CATALOGO_INDICADORES_DISTORCAO.map((i, ordem) => ({
        chave: i.chave,
        rotulo: i.rotulo,
        etapa: i.etapa,
        nivel: i.nivel,
        ordem: ordem + 1,
      })),
      fonte: FONTE_FICTICIA,
    },
  };
}

/**
 * `GET /distorcao-idade-serie/municipios/{co}/serie` simulado. Lança `HttpErrorResponse`
 * como a API: 404 para município fora do recorte, 422 para recorte inválido.
 */
export function gerarSerieFicticia(
  p: ParametrosSerieDistorcaoDto,
): SerieTemporalDistorcaoResponseDto {
  const municipio = MUNICIPIOS_SIE.find((m) => m.co_municipio === p.co_municipio);
  if (!municipio) {
    throw erroHttp(404, 'not_found', 'Município não encontrado no recorte do SIE.');
  }
  const primeiroAno = ANOS_DISTORCAO_PADRAO[0];
  const ultimoAno = ANOS_DISTORCAO_PADRAO[ANOS_DISTORCAO_PADRAO.length - 1];
  const dependencia = p.dependencia as DependenciaDistorcao;
  const localizacao = p.localizacao as LocalizacaoDistorcao;
  const chaves = new Set(p.indicadores);
  const indicadores = CATALOGO_INDICADORES_DISTORCAO.filter((i) => chaves.has(i.chave));
  if (
    p.ano_inicio >= p.ano_fim ||
    p.ano_inicio < primeiroAno ||
    p.ano_fim > ultimoAno ||
    !DEPENDENCIAS_DISTORCAO.includes(dependencia) ||
    !LOCALIZACOES_DISTORCAO.includes(localizacao) ||
    indicadores.length === 0 ||
    indicadores.length !== p.indicadores.length
  ) {
    throw erroHttp(422, 'validation_error', 'Recorte inválido.');
  }

  const anos: number[] = [];
  for (let ano = p.ano_inicio; ano <= p.ano_fim; ano++) anos.push(ano);

  const series = indicadores.map((indicador) => {
    const pontos: PontoDistorcaoDto[] = anos.map((ano) => {
      const estado = estadoFixo(p.co_municipio, dependencia, localizacao, indicador.chave, ano);
      return estado
        ? { ano, taxa_percentual: null, estado }
        : {
            ano,
            taxa_percentual: taxaFicticia(
              p.co_municipio,
              dependencia,
              localizacao,
              indicador.chave,
              ano,
            ),
            estado: 'disponivel',
          };
    });
    return { indicador: indicador.chave, pontos, variacao: variacaoDosExtremos(pontos) };
  });

  return {
    descricao: 'analise_temporal_distorcao_idade_serie_municipio',
    data: {
      municipio,
      filtros: {
        ano_inicio: p.ano_inicio,
        ano_fim: p.ano_fim,
        dependencia,
        localizacao,
        indicadores: indicadores.map((i) => i.chave),
      },
      series,
      fonte: FONTE_FICTICIA,
      metodologia: METODOLOGIA_FICTICIA,
    },
  };
}

/**
 * `GET /distorcao-idade-serie/municipios/{co}` (BE16) simulado, para testar o FE18 enquanto
 * a BE16 não está publicada. Usa as mesmas regras e taxas da série fictícia, então o mesmo
 * recorte mostra os mesmos valores na Visão geral e na Análise temporal.
 */
export function gerarVisaoGeralFicticia(
  coMunicipio: number,
  ano: number | null,
  dependencia: DependenciaDistorcao,
  localizacao: LocalizacaoDistorcao,
): VisaoGeralTdiResponse {
  const municipio = MUNICIPIOS_SIE.find((m) => m.co_municipio === coMunicipio);
  if (!municipio) {
    throw erroHttp(404, 'not_found', 'Município não encontrado no recorte do SIE.');
  }
  const exercicio = ano ?? ANOS_DISTORCAO_PADRAO[ANOS_DISTORCAO_PADRAO.length - 1];
  if (!ANOS_DISTORCAO_PADRAO.includes(exercicio)) {
    throw erroHttp(422, 'validation_error', 'Ano não carregado.');
  }
  const taxas: TaxaTdi[] = CATALOGO_INDICADORES_DISTORCAO.map((i) => {
    const estado = estadoFixo(coMunicipio, dependencia, localizacao, i.chave, exercicio);
    const indicador = i.chave as IndicadorTdi;
    if (estado) {
      return {
        indicador,
        estado,
        taxa_percentual: null,
        valor_original: estado === 'nao_informado' ? '--' : null,
        proveniencia: null,
      };
    }
    const taxa = taxaFicticia(coMunicipio, dependencia, localizacao, i.chave, exercicio);
    return {
      indicador,
      estado: 'disponivel',
      taxa_percentual: taxa,
      valor_original: String(taxa),
      proveniencia: null,
    };
  });
  return {
    descricao: 'visao_geral_distorcao_idade_serie_municipio',
    data: {
      municipio,
      filtros: {
        ano: exercicio,
        dependencia,
        localizacao,
        indicadores: CATALOGO_INDICADORES_DISTORCAO.map((i) => i.chave as IndicadorTdi),
      },
      taxas,
      fonte: { ...FONTE_FICTICIA, url: '' },
      metodologia: {
        ...METODOLOGIA_FICTICIA,
        versao: 'distorcao-idade-serie-v1-provisoria',
      },
    },
  };
}
