/**
 * Dados FICTÍCIOS da análise temporal de conectividade, no formato da BE24 (#123). Servem ao
 * modo de prévia (`conectividadeTemporalFicticia: true`) e aos testes.
 *
 * O mock sorteia os valores brutos de cada escola (0/1, código de rede local, quantidade) e os
 * agrega com as regras da BE24: `null` e o código 9 ficam fora do denominador válido, o marcador
 * 88888 fica fora da soma e da média, e a escola-alvo sai dos pares. Tudo é determinístico e
 * cobre os estados das telas:
 * - Breves: falha de consulta (503) na escola e no município;
 * - rede "Federal": nenhuma escola elegível (denominador zero, sem pares);
 * - município com código múltiplo de 7: 2023 sem informação em nenhuma escola;
 * - escola com INEP múltiplo de 11: sem registro no Censo em 2024;
 * - escola com INEP múltiplo de 17: 88888 em tablets para alunos em 2025 (valor extremo);
 * - Cametá: nenhuma escola com tablet para alunos (zero declarado, que não é ausência).
 */
import { HttpErrorResponse } from '@angular/common/http';

import {
  CategoriaConectividadeDto,
  ComparacaoConectividadeResponseDto,
  IndicadorAgregadoConectividadeDto,
  IndicadorComparacaoConectividadeDto,
  IndicadorEscolaConectividadeDto,
  MINIMO_ANOS_BE24_ESCOLA,
  MINIMO_ANOS_BE24_MUNICIPIO,
  MunicipioConectividadeTemporalResponseDto,
  ParametrosConectividadeTemporalDto,
  PontoComparacaoConectividadeDto,
  TipoMetricaConectividadeDto,
} from '../models/conectividade-temporal.contrato';
import {
  CATEGORIAS_REDE_LOCAL,
  CHAVES_METRICAS_CONECTIVIDADE,
  METRICA_CONECTIVIDADE_POR_CHAVE,
} from '../models/conectividade-temporal.models';
import { EscolaBuscaModel } from '../models/infraestrutura.models';

const MUNICIPIO_COM_FALHA = 1501808; // Breves
const MUNICIPIO_SEM_TABLET = 1502103; // Cametá
const VALOR_EXTREMO = 88888;
const NAO_INFORMADO = 9;
const COM_CODIGO_NAO_INFORMADO = new Set([
  'in_acesso_internet_computador',
  'in_aces_internet_disp_pessoais',
  'tp_rede_local',
]);
/** Quantidade de cada equipamento e a presença que a acompanha. */
const PRESENCA_DA_QUANTIDADE: Readonly<Record<string, string>> = {
  qt_desktop_aluno: 'in_desktop_aluno',
  qt_comp_portatil_aluno: 'in_comp_portatil_aluno',
  qt_tablet_aluno: 'in_tablet_aluno',
};

const UNIDADES: Record<TipoMetricaConectividadeDto, string> = {
  presenca: 'resposta_0_1',
  categoria: 'codigo_categoria',
  quantidade: 'equipamentos',
};
const REGRAS: Record<TipoMetricaConectividadeDto, string> = {
  presenca:
    'Percentual = 100 x escolas com resposta 1 / escolas com resposta válida (0 ou 1); NULL e códigos especiais de não informado, quando previstos no campo, ficam fora do denominador.',
  categoria:
    'Distribuição por código de categoria; percentual = 100 x escolas na categoria / respostas válidas (códigos 0 a 3); código 9 e NULL ficam fora.',
  quantidade:
    'Total = soma das quantidades diferentes de 88888; média = total / escolas com quantidade utilizável. O marcador 88888 é contado à parte.',
};
const OBSERVACAO_EXTREMO =
  'O código 88888 é um marcador de valor extremo do Censo Escolar; foi preservado na contagem de registros, mas excluído de soma e média.';
const AVISOS = [
  'Valores simulados no formato da BE24: não são dados do Censo Escolar.',
  'IN_* é presença 0/1; TP_REDE_LOCAL é categoria; QT_* são quantidades absolutas.',
  'O marcador 88888 de valor extremo é preservado e excluído de soma e média de equipamentos.',
];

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

const codigoTexto = (texto: string): number =>
  [...texto].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

const arredondar = (v: number): number => Math.round(v * 100) / 100;
const percentual = (parte: number, total: number): number | null =>
  total > 0 ? arredondar((100 * parte) / total) : null;

const erroHttp = (status: number, code: string, message: string): HttpErrorResponse =>
  new HttpErrorResponse({ status, error: { code, message } });

const tipoDe = (chave: string): TipoMetricaConectividadeDto =>
  METRICA_CONECTIVIDADE_POR_CHAVE.get(chave)!.tipo;

const informado = (chave: string, valor: number | null): valor is number =>
  valor !== null && !(COM_CODIGO_NAO_INFORMADO.has(chave) && valor === NAO_INFORMADO);

function validar(params: ParametrosConectividadeTemporalDto, minimoAnos: number): string[] {
  if (params.ano_fim - params.ano_inicio + 1 < minimoAnos) {
    throw erroHttp(422, 'validation_error', 'Intervalo de anos menor que o mínimo da rota.');
  }
  const metricas = params.indicadores?.length
    ? params.indicadores
    : [...CHAVES_METRICAS_CONECTIVIDADE];
  if (metricas.some((m) => !METRICA_CONECTIVIDADE_POR_CHAVE.has(m))) {
    throw erroHttp(422, 'validation_error', 'Métrica de conectividade não suportada.');
  }
  // A API devolve as métricas na ordem do pedido; o front pede na ordem do catálogo.
  return metricas;
}

function anosDoRecorte(inicio: number, fim: number): number[] {
  return Array.from({ length: fim - inicio + 1 }, (_, i) => inicio + i);
}

type Registro = Record<string, number | null>;

/** Valores brutos de uma escola num ano, em todas as métricas. */
function sortearRegistro(coMunicipio: number, idEscola: number, ano: number): Registro {
  const registro: Registro = {};
  const semRegistroNoAno = coMunicipio % 7 === 0 && ano === 2023;
  for (const chave of CHAVES_METRICAS_CONECTIVIDADE) {
    const id = codigoTexto(chave);
    if (semRegistroNoAno || aleatorio(coMunicipio, idEscola, ano, id, 5) < 0.04) {
      registro[chave] = null;
      continue;
    }
    const tipo = tipoDe(chave);
    if (tipo === 'categoria') {
      const r = aleatorio(coMunicipio, idEscola, ano, id);
      registro[chave] = r < 0.3 ? NAO_INFORMADO : r < 0.37 ? 0 : r < 0.47 ? 1 : r < 0.87 ? 2 : 3;
    } else if (tipo === 'presenca') {
      const chance =
        0.2 +
        aleatorio(coMunicipio, id) * 0.55 +
        (ano - 2022) * 0.04 +
        (aleatorio(idEscola) - 0.5) * 0.3;
      const nulo = COM_CODIGO_NAO_INFORMADO.has(chave) && aleatorio(idEscola, ano, id, 9) < 0.08;
      registro[chave] = nulo
        ? NAO_INFORMADO
        : aleatorio(coMunicipio, idEscola, ano, id) < chance
          ? 1
          : 0;
    }
  }
  if (coMunicipio === MUNICIPIO_SEM_TABLET && registro['in_tablet_aluno'] !== null) {
    registro['in_tablet_aluno'] = 0;
  }
  // A quantidade segue a presença: sem o recurso, zero equipamentos.
  for (const [quantidade, presenca] of Object.entries(PRESENCA_DA_QUANTIDADE)) {
    const tem = registro[presenca];
    registro[quantidade] =
      tem === null || semRegistroNoAno
        ? null
        : tem === 1
          ? 1 + Math.floor(aleatorio(coMunicipio, idEscola, ano, codigoTexto(quantidade)) * 24)
          : 0;
  }
  return registro;
}

interface EscolaSimulada {
  id: number;
  rede: string;
  pibid: boolean;
}

const REDES = ['Municipal', 'Estadual', 'Privada'] as const;

/** Escolas elegíveis do município no ano (a rede Federal não tem nenhuma). */
function escolasDoMunicipio(coMunicipio: number, ano: number): EscolaSimulada[] {
  const quantidade = 10 + Math.floor(aleatorio(coMunicipio, 3) * 50) + (ano - 2022);
  return Array.from({ length: quantidade }, (_, i) => ({
    id: coMunicipio * 1000 + i,
    rede: REDES[Math.floor(aleatorio(coMunicipio, i, 11) * 10) < 6 ? 0 : i % 2 === 0 ? 1 : 2],
    pibid: aleatorio(coMunicipio, i, 13) < 0.2,
  }));
}

function filtrarEscolas(
  escolas: readonly EscolaSimulada[],
  params: ParametrosConectividadeTemporalDto,
): EscolaSimulada[] {
  const redes = params.rede_ensino ?? [];
  return escolas.filter(
    (e) =>
      (!redes.length || redes.includes(e.rede as (typeof redes)[number])) &&
      (params.pibid === undefined || e.pibid === params.pibid),
  );
}

function agregar(
  chave: string,
  valores: readonly (number | null)[],
): IndicadorAgregadoConectividadeDto {
  const tipo = tipoDe(chave);
  const validos = valores.filter((v): v is number => informado(chave, v));
  const base: IndicadorAgregadoConectividadeDto = {
    tipo,
    unidade: UNIDADES[tipo],
    regra_calculo: REGRAS[tipo],
    quantidade_escolas_elegiveis: valores.length,
    quantidade_escolas_validas: validos.length,
    quantidade_escolas_sem_dados: valores.length - validos.length,
    cobertura_percentual: percentual(validos.length, valores.length),
    quantidade_presentes: null,
    percentual_presentes: null,
    categorias: null,
    quantidade_total: null,
    quantidade_escolas_com_quantidade: null,
    quantidade_escolas_com_valor_extremo: null,
    media_por_escola: null,
    observacao_valor_extremo: null,
  };
  if (tipo === 'presenca') {
    const presentes = validos.filter((v) => v === 1).length;
    return {
      ...base,
      quantidade_presentes: presentes,
      percentual_presentes: percentual(presentes, validos.length),
    };
  }
  if (tipo === 'categoria') {
    const categorias: CategoriaConectividadeDto[] = CATEGORIAS_REDE_LOCAL.map((c) => ({
      codigo: c.codigo,
      descricao: c.descricao,
      quantidade_escolas: validos.filter((v) => v === c.codigo).length,
      percentual_validos:
        percentual(validos.filter((v) => v === c.codigo).length, validos.length) ?? 0,
    })).filter((c) => c.quantidade_escolas > 0);
    return { ...base, categorias };
  }
  const agregaveis = validos.filter((v) => v !== VALOR_EXTREMO);
  const total = agregaveis.reduce((a, b) => a + b, 0);
  return {
    ...base,
    quantidade_total: total,
    quantidade_escolas_com_quantidade: agregaveis.length,
    quantidade_escolas_com_valor_extremo: validos.length - agregaveis.length,
    media_por_escola: agregaveis.length ? arredondar(total / agregaveis.length) : null,
    observacao_valor_extremo: OBSERVACAO_EXTREMO,
  };
}

const temInformacao = (registro: Registro, metricas: readonly string[]): boolean =>
  metricas.some((m) => informado(m, registro[m]));

/** Simula `GET /conectividade/analise-temporal/municipios/{co_municipio}`. */
export function gerarMunicipioConectividadeFicticio(
  municipio: { co_municipio: number; no_municipio: string },
  params: ParametrosConectividadeTemporalDto,
): MunicipioConectividadeTemporalResponseDto {
  const metricas = validar(params, MINIMO_ANOS_BE24_MUNICIPIO);
  const co = municipio.co_municipio;
  if (co === MUNICIPIO_COM_FALHA) {
    throw erroHttp(503, 'warehouse_unavailable', 'Falha simulada: serviço de dados indisponível.');
  }
  const serie = anosDoRecorte(params.ano_inicio, params.ano_fim).map((ano) => {
    const registros = filtrarEscolas(escolasDoMunicipio(co, ano), params).map((e) =>
      sortearRegistro(co, e.id, ano),
    );
    const comInformacao = registros.filter((r) => temInformacao(r, metricas)).length;
    return {
      ano,
      quantidade_escolas_elegiveis: registros.length,
      quantidade_escolas_com_informacao: comInformacao,
      quantidade_escolas_sem_dados: registros.length - comInformacao,
      cobertura_informacao_percentual: percentual(comInformacao, registros.length),
      situacao:
        registros.length === 0
          ? 'denominador_zero'
          : comInformacao === 0
            ? 'sem_dados'
            : 'com_dados',
      indicadores: Object.fromEntries(
        metricas.map((m) => [
          m,
          agregar(
            m,
            registros.map((r) => r[m]),
          ),
        ]),
      ),
    } as const;
  });
  return {
    descricao: 'analise_temporal_conectividade_municipio',
    data: {
      municipio: { ...municipio },
      filtros: {
        rede_ensino: [...(params.rede_ensino ?? [])],
        pibid: params.pibid ?? null,
        ano_inicio: params.ano_inicio,
        ano_fim: params.ano_fim,
        indicadores: metricas,
      },
      metodologia: {
        versao: 'conectividade-municipio-v1-provisoria-ficticia',
        homologada: false,
        formula: 'agregacao_por_tipo_de_metrica',
        tipos_metricas: Object.fromEntries(metricas.map((m) => [m, tipoDe(m)])),
        avisos: [...AVISOS],
      },
      serie,
    },
  };
}

function valorDaEscola(chave: string, valor: number | null): IndicadorEscolaConectividadeDto {
  const tipo = tipoDe(chave);
  const naoInformado = COM_CODIGO_NAO_INFORMADO.has(chave) && valor === NAO_INFORMADO;
  return {
    tipo,
    unidade: UNIDADES[tipo],
    regra_calculo: REGRAS[tipo],
    valor,
    informacao_disponivel: informado(chave, valor),
    descricao_valor: naoInformado ? 'Não informado' : null,
    ...(tipo === 'categoria'
      ? {
          descricao_categoria:
            CATEGORIAS_REDE_LOCAL.find((c) => c.codigo === valor)?.descricao ??
            (naoInformado ? 'Não informado' : null),
        }
      : {}),
    ...(tipo === 'quantidade' ? { valor_extremo: valor === VALOR_EXTREMO } : {}),
  };
}

function compararMetrica(
  chave: string,
  valorEscola: number | null,
  pares: readonly (number | null)[],
): IndicadorComparacaoConectividadeDto {
  const agregado = agregar(chave, pares);
  const valido = informado(chave, valorEscola);
  const escolaPercentual = agregado.tipo === 'presenca' && valido ? valorEscola * 100 : null;
  const categoria =
    agregado.tipo === 'categoria'
      ? (CATEGORIAS_REDE_LOCAL.find((c) => c.codigo === valorEscola)?.descricao ?? null)
      : null;
  const media = agregado.media_por_escola;
  return {
    ...agregado,
    valor_escola: valorEscola,
    escola_percentual: escolaPercentual,
    diferenca_pontos_percentuais:
      escolaPercentual !== null && agregado.percentual_presentes !== null
        ? arredondar(escolaPercentual - agregado.percentual_presentes)
        : null,
    escola_codigo_categoria: agregado.tipo === 'categoria' ? valorEscola : null,
    descricao_categoria_escola: categoria,
    escola_informacao_disponivel: agregado.tipo === 'quantidade' ? null : valido,
    descricao_valor_escola:
      COM_CODIGO_NAO_INFORMADO.has(chave) && valorEscola === NAO_INFORMADO ? 'Não informado' : null,
    diferenca_para_media:
      agregado.tipo === 'quantidade' && valido && valorEscola !== VALOR_EXTREMO && media !== null
        ? arredondar(valorEscola - media)
        : null,
    valor_escola_extremo: agregado.tipo === 'quantidade' ? valorEscola === VALOR_EXTREMO : null,
  };
}

/** Simula `GET /conectividade/analise-temporal/escolas/{co_entidade}/comparacao-municipio`. */
export function gerarComparacaoConectividadeFicticia(
  escola: EscolaBuscaModel,
  params: ParametrosConectividadeTemporalDto,
): ComparacaoConectividadeResponseDto {
  const metricas = validar(params, MINIMO_ANOS_BE24_ESCOLA);
  const co = escola.codigoMunicipio;
  if (co === null || !escola.municipio) {
    throw erroHttp(404, 'not_found', 'Escola sem município de referência no recorte do SIE.');
  }
  if (co === MUNICIPIO_COM_FALHA) {
    throw erroHttp(503, 'warehouse_unavailable', 'Falha simulada: serviço de dados indisponível.');
  }
  const inep = escola.co_entidade;
  const anos = anosDoRecorte(params.ano_inicio, params.ano_fim);

  const serie = anos.map((ano): PontoComparacaoConectividadeDto => {
    if (inep % 11 === 0 && ano === 2024) {
      return {
        ano,
        situacao: 'escola_sem_dados',
        municipio_referencia: null,
        pibid_escola: null,
        quantidade_pares_elegiveis: 0,
        quantidade_pares_com_informacao: 0,
        indicadores_escola: Object.fromEntries(metricas.map((m) => [m, valorDaEscola(m, null)])),
        comparacao_municipal: null,
      };
    }
    const registro = sortearRegistro(co, inep, ano);
    if (inep % 17 === 0 && ano === 2025 && registro['qt_tablet_aluno'] !== null) {
      registro['qt_tablet_aluno'] = VALOR_EXTREMO;
    }
    const pares = filtrarEscolas(escolasDoMunicipio(co, ano), params).map((e) =>
      sortearRegistro(co, e.id, ano),
    );
    const paresComInformacao = pares.filter((r) => temInformacao(r, metricas)).length;
    const situacao = !temInformacao(registro, metricas)
      ? 'escola_sem_dados'
      : pares.length === 0
        ? 'sem_pares_municipio'
        : paresComInformacao === 0
          ? 'sem_pares_validos'
          : 'disponivel';
    return {
      ano,
      situacao,
      municipio_referencia: { co_municipio: co, no_municipio: escola.municipio },
      pibid_escola: aleatorio(inep, 13) < 0.2,
      quantidade_pares_elegiveis: pares.length,
      quantidade_pares_com_informacao: paresComInformacao,
      indicadores_escola: Object.fromEntries(
        metricas.map((m) => [m, valorDaEscola(m, registro[m])]),
      ),
      comparacao_municipal: Object.fromEntries(
        metricas.map((m) => [
          m,
          compararMetrica(
            m,
            registro[m],
            pares.map((p) => p[m]),
          ),
        ]),
      ),
    };
  });

  return {
    descricao: 'comparacao_conectividade_escola_municipio',
    data: {
      escola: { co_entidade: inep, no_entidade: escola.nome },
      filtros: {
        rede_ensino: [...(params.rede_ensino ?? [])],
        pibid: params.pibid ?? null,
        ano_inicio: params.ano_inicio,
        ano_fim: params.ano_fim,
        indicadores: metricas,
      },
      metodologia: {
        versao: 'conectividade-escola-municipio-v1-provisoria-ficticia',
        homologada: false,
        anos,
        tipos_metricas: Object.fromEntries(metricas.map((m) => [m, tipoDe(m)])),
        regra_escola:
          'A escola consultada permanece como alvo, independentemente dos filtros de rede e PIBID aplicados às referências.',
        fonte_vinculo_historico: 'silver.infraestrutura_comum',
        avisos: [...AVISOS],
      },
      serie,
    },
  };
}
