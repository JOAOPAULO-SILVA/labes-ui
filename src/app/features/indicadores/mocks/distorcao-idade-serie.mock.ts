/**
 * Dados FICTÍCIOS da distorção idade-série, no formato exato da BE16/BE17 (tipos gerados do
 * OpenAPI em `core/api`). Cada função simula uma rota e recebe os mesmos parâmetros da função
 * gerada, então a facade troca a API pelos dados fictícios sem mudar mais nada. Servem para
 * os ambientes cuja API ainda não publica a BE16/BE17; a tela sempre avisa que são simulados.
 *
 * Municípios e códigos IBGE são os reais do SIE; as taxas são inventadas de forma
 * determinística (o mesmo recorte devolve sempre os mesmos valores). Regras fixas para
 * exercitar os estados da interface:
 * - Federal na zona rural: combinação inexistente, série inteira `sem_registro`;
 * - rede Municipal no Ensino Médio: `sem_registro`;
 * - 4ª série do Ensino Médio fora das redes Federal e Estadual: `nao_informado` ("--");
 * - Abaetetuba (1500107), Ensino Médio em 2023: `nao_informado` (lacuna no meio da série);
 * - 1º ano do Fundamental nas redes Federal e Privada: 0,0 (zero real, não ausência).
 * Também simula os erros da API, com o corpo `{ code, message }` da BE16/BE17: município fora
 * do recorte (404) e recorte inválido (422, nas mesmas validações do back).
 */
import { HttpErrorResponse } from '@angular/common/http';

import { GetSerieTemporalTdiDistorcaoIdadeSerieMunicipiosCoMunicipioSerieTemporalGet$Params as ParametrosSerieTemporalTdi } from '../../../core/api/fn/distorcao-idade-serie/get-serie-temporal-tdi-distorcao-idade-serie-municipios-co-municipio-serie-temporal-get';
import { GetVisaoGeralTdiDistorcaoIdadeSerieMunicipiosCoMunicipioGet$Params as ParametrosVisaoGeralTdi } from '../../../core/api/fn/distorcao-idade-serie/get-visao-geral-tdi-distorcao-idade-serie-municipios-co-municipio-get';
import { DependenciaTdi } from '../../../core/api/models/dependencia-tdi';
import { ErroTdiResponse } from '../../../core/api/models/erro-tdi-response';
import { FiltrosTdiResponse } from '../../../core/api/models/filtros-tdi-response';
import { FonteTdi } from '../../../core/api/models/fonte-tdi';
import { IndicadorTdi } from '../../../core/api/models/indicador-tdi';
import { LocalizacaoTdi } from '../../../core/api/models/localizacao-tdi';
import { MetodologiaTdi } from '../../../core/api/models/metodologia-tdi';
import { MunicipioTdi } from '../../../core/api/models/municipio-tdi';
import { SerieTemporalTdiResponse } from '../../../core/api/models/serie-temporal-tdi-response';
import { TaxaTdi } from '../../../core/api/models/taxa-tdi';
import { VisaoGeralTdiResponse } from '../../../core/api/models/visao-geral-tdi-response';
import {
  ANOS_DISTORCAO_PADRAO,
  CATALOGO_INDICADORES_DISTORCAO,
  DEPENDENCIAS_DISTORCAO,
  LOCALIZACOES_DISTORCAO,
  infoIndicadorDistorcao,
} from '../models/distorcao-idade-serie.models';
import { diferencaEmPontos } from '../utils/distorcao-idade-serie';

/** Os 22 municípios do SIE (`public/assets/geojson/municipios_pibid.geojson`). */
export const MUNICIPIOS_SIE: readonly MunicipioTdi[] = [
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

/** Sem URL: a BE16/BE17 sempre manda texto, e o mapper trata o vazio como "sem link". */
export const FONTE_FICTICIA: FonteTdi = {
  nome: 'Dados fictícios no formato da BE16/BE17 — não são taxas do INEP',
  url: '',
  anos_referencia: [...ANOS_DISTORCAO_PADRAO],
  data_carga: null,
};

export const METODOLOGIA_FICTICIA: MetodologiaTdi = {
  versao: 'distorcao-idade-serie-v1-provisoria',
  homologada: false,
  definicao:
    'Percentual de alunos com idade dois anos ou mais acima da recomendada para a série que cursam.',
  precisao_casas_decimais: 1,
  avisos: ['Valores simulados para desenvolver a interface; não usar em análises.'],
};

const ABAETETUBA = 1500107;
const PRIMEIRO_ANO = ANOS_DISTORCAO_PADRAO[0];
const ULTIMO_ANO = ANOS_DISTORCAO_PADRAO[ANOS_DISTORCAO_PADRAO.length - 1];

/** Taxa de referência de cada medida (valores inventados, só para dar forma às séries). */
const BASE_INDICADOR: Readonly<Record<IndicadorTdi, number>> = {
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

const FATOR_DEPENDENCIA: Readonly<Record<DependenciaTdi, number>> = {
  Total: 1,
  Pública: 1.08,
  Federal: 0.3,
  Estadual: 1.2,
  Municipal: 1.05,
  Privada: 0.25,
};

const FATOR_LOCALIZACAO: Readonly<Record<LocalizacaoTdi, number>> = {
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

function erroHttp(status: number, code: ErroTdiResponse['code'], message: string) {
  const error: ErroTdiResponse = { code, message };
  return new HttpErrorResponse({ status, statusText: code, error });
}

const recorteInvalido = (message: string) => erroHttp(422, 'validation_error', message);

function buscarMunicipio(coMunicipio: number): MunicipioTdi {
  const municipio = MUNICIPIOS_SIE.find((m) => m.co_municipio === coMunicipio);
  if (!municipio) {
    throw erroHttp(404, 'not_found', 'Município não encontrado no recorte do SIE.');
  }
  return municipio;
}

/** Campo da planilha do INEP (ex.: `FUN_AF_CAT_0`, `MED_02_CAT_0`), como no catálogo da BE16. */
function campoInep(chave: IndicadorTdi): string {
  const prefixo = chave.startsWith('medio') ? 'MED' : 'FUN';
  const serie = /_(\d)_/.exec(chave)?.[1];
  if (serie) return `${prefixo}_0${serie}_CAT_0`;
  if (chave === 'fundamental_anos_iniciais') return 'FUN_AI_CAT_0';
  if (chave === 'fundamental_anos_finais') return 'FUN_AF_CAT_0';
  return `${prefixo}_CAT_0`;
}

function estadoFixo(
  coMunicipio: number,
  dependencia: DependenciaTdi,
  localizacao: LocalizacaoTdi,
  indicador: IndicadorTdi,
  ano: number,
): Exclude<TaxaTdi['estado'], 'disponivel'> | null {
  const medio = indicador.startsWith('medio');
  if (dependencia === 'Federal' && localizacao === 'Rural') return 'sem_registro';
  if (dependencia === 'Municipal' && medio) return 'sem_registro';
  if (indicador === 'medio_4_serie' && dependencia !== 'Federal' && dependencia !== 'Estadual') {
    return 'nao_informado';
  }
  if (coMunicipio === ABAETETUBA && medio && ano === 2023) return 'nao_informado';
  return null;
}

function valorFicticio(
  coMunicipio: number,
  dependencia: DependenciaTdi,
  localizacao: LocalizacaoTdi,
  indicador: IndicadorTdi,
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
  const tendencia = (sobe ? 1 : -1) * ritmo * (ano - PRIMEIRO_ANO);
  const ruido =
    (aleatorio(`${coMunicipio}|${dependencia}|${localizacao}|${indicador}|${ano}`) - 0.5) * 2.4;
  const valor =
    BASE_INDICADOR[indicador] *
      fatorMunicipio *
      FATOR_DEPENDENCIA[dependencia] *
      FATOR_LOCALIZACAO[localizacao] +
    tendencia +
    ruido;
  return Math.round(Math.min(90, Math.max(0.5, valor)) * 10) / 10;
}

/** Taxa de uma medida num ano, como a BE16/BE17 devolve (sem proveniência). */
function taxaFicticia(
  coMunicipio: number,
  dependencia: DependenciaTdi,
  localizacao: LocalizacaoTdi,
  indicador: IndicadorTdi,
  ano: number,
): TaxaTdi {
  const estado = estadoFixo(coMunicipio, dependencia, localizacao, indicador, ano);
  if (estado) {
    return {
      indicador,
      estado,
      taxa_percentual: null,
      valor_original: estado === 'nao_informado' ? '--' : null,
      proveniencia: null,
    };
  }
  const taxa = valorFicticio(coMunicipio, dependencia, localizacao, indicador, ano);
  return {
    indicador,
    estado: 'disponivel',
    taxa_percentual: taxa,
    valor_original: String(taxa),
    proveniencia: null,
  };
}

const dependenciaValida = (valor: string): valor is DependenciaTdi =>
  (DEPENDENCIAS_DISTORCAO as readonly string[]).includes(valor);

const localizacaoValida = (valor: string): valor is LocalizacaoTdi =>
  (LOCALIZACOES_DISTORCAO as readonly string[]).includes(valor);

/** `GET /distorcao-idade-serie/filtros` (BE16) simulado. */
export function gerarFiltrosFicticios(): FiltrosTdiResponse {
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
        campo_inep: campoInep(i.chave),
      })),
      fonte: FONTE_FICTICIA,
    },
  };
}

/**
 * `GET /distorcao-idade-serie/municipios/{co}/serie-temporal` (BE17) simulado: uma série
 * (etapa + série) por consulta, um ponto por ano do intervalo. Lança `HttpErrorResponse` com
 * as mesmas validações e na mesma ordem do back: 422 para recorte inválido, depois 404.
 */
export function gerarSerieFicticia(p: ParametrosSerieTemporalTdi): SerieTemporalTdiResponse {
  const dependencia = p.dependencia ?? 'Total';
  const localizacao = p.localizacao ?? 'Total';
  if (!ANOS_DISTORCAO_PADRAO.includes(p.ano_inicio) || !ANOS_DISTORCAO_PADRAO.includes(p.ano_fim)) {
    throw recorteInvalido(`Os anos devem estar entre ${PRIMEIRO_ANO} e ${ULTIMO_ANO}.`);
  }
  if (p.ano_inicio >= p.ano_fim) {
    throw recorteInvalido('O período deve conter pelo menos dois anos inclusivos.');
  }
  if (!dependenciaValida(dependencia) || !localizacaoValida(localizacao)) {
    throw recorteInvalido('Dependência administrativa ou localização inválida.');
  }
  const indicador = infoIndicadorDistorcao(p.serie);
  if (!indicador) throw recorteInvalido('Série não pertence ao catálogo TDI.');
  if (indicador.etapa !== p.etapa) {
    throw recorteInvalido('A série selecionada não pertence à etapa informada.');
  }
  const municipio = buscarMunicipio(p.co_municipio);

  const serie: SerieTemporalTdiResponse['data']['serie'] = [];
  for (let ano = p.ano_inicio; ano <= p.ano_fim; ano++) {
    serie.push({
      ano,
      taxa: taxaFicticia(p.co_municipio, dependencia, localizacao, indicador.chave, ano),
    });
  }
  const inicial = serie[0].taxa.taxa_percentual;
  const final = serie[serie.length - 1].taxa.taxa_percentual;
  const calculada = inicial !== null && final !== null;

  return {
    descricao: 'serie_temporal_distorcao_idade_serie_municipio',
    data: {
      municipio,
      filtros: {
        ano_inicio: p.ano_inicio,
        ano_fim: p.ano_fim,
        dependencia,
        localizacao,
        etapa: indicador.etapa,
        serie: indicador.chave,
      },
      serie,
      variacao: {
        ano_inicio: p.ano_inicio,
        ano_fim: p.ano_fim,
        estado: calculada ? 'disponivel' : 'indisponivel',
        pontos_percentuais: calculada ? diferencaEmPontos(final, inicial) : null,
      },
      fonte: FONTE_FICTICIA,
      metodologia: METODOLOGIA_FICTICIA,
    },
  };
}

/**
 * `GET /distorcao-idade-serie/municipios/{co}` (BE16) simulado. Usa as mesmas regras e taxas
 * da série fictícia, então o mesmo recorte mostra os mesmos valores na Visão geral e na
 * Análise temporal. Sem `ano`, usa o último exercício, como a API.
 */
export function gerarVisaoGeralFicticia(p: ParametrosVisaoGeralTdi): VisaoGeralTdiResponse {
  const ano = p.ano ?? ULTIMO_ANO;
  const dependencia = p.dependencia ?? 'Total';
  const localizacao = p.localizacao ?? 'Total';
  if (!ANOS_DISTORCAO_PADRAO.includes(ano)) {
    throw recorteInvalido('Ano não carregado.');
  }
  const municipio = buscarMunicipio(p.co_municipio);
  const pedidos = new Set<string>(
    p.indicadores ?? CATALOGO_INDICADORES_DISTORCAO.map((i) => i.chave),
  );
  const indicadores = CATALOGO_INDICADORES_DISTORCAO.filter((i) => pedidos.has(i.chave));

  return {
    descricao: 'visao_geral_distorcao_idade_serie_municipio',
    data: {
      municipio,
      filtros: {
        ano,
        dependencia,
        localizacao,
        indicadores: indicadores.map((i) => i.chave),
      },
      taxas: indicadores.map((i) =>
        taxaFicticia(p.co_municipio, dependencia, localizacao, i.chave, ano),
      ),
      fonte: FONTE_FICTICIA,
      metodologia: METODOLOGIA_FICTICIA,
    },
  };
}
