import { DependenciaTdi } from '../../../core/api/models/dependencia-tdi';
import { EtapaTdi } from '../../../core/api/models/etapa-tdi';
import { FiltrosTdiResponse } from '../../../core/api/models/filtros-tdi-response';
import { FonteTdi } from '../../../core/api/models/fonte-tdi';
import { IndicadorTdi } from '../../../core/api/models/indicador-tdi';
import { LocalizacaoTdi } from '../../../core/api/models/localizacao-tdi';
import { MetodologiaTdi } from '../../../core/api/models/metodologia-tdi';
import { SerieTemporalTdiResponse } from '../../../core/api/models/serie-temporal-tdi-response';
import { TaxaTdi } from '../../../core/api/models/taxa-tdi';
import { VisaoGeralTdiResponse } from '../../../core/api/models/visao-geral-tdi-response';
import {
  ANOS_DISTORCAO_PADRAO,
  CATALOGO_INDICADORES_DISTORCAO,
  CatalogoDistorcaoModel,
  ComparacaoDistorcaoModel,
  ConsultaComparacaoDistorcao,
  DEPENDENCIAS_DISTORCAO,
  DependenciaDistorcao,
  EstadoTaxaDistorcao,
  EtapaDistorcao,
  FonteDistorcaoModel,
  IndicadorDistorcao,
  LOCALIZACOES_DISTORCAO,
  LocalizacaoDistorcao,
  MetodologiaDistorcaoModel,
  PontoDistorcaoModel,
  SerieTemporalDistorcaoModel,
  TaxaDistorcaoModel,
  VisaoGeralDistorcaoModel,
  infoIndicadorDistorcao,
} from '../models/distorcao-idade-serie.models';
import { ErroComparacaoMunicipioModel } from '../models/infraestrutura.models';
import { mapComparacaoEscolaMunicipioErro } from './infraestrutura.mapper';
import { PRECISAO_PADRAO_DISTORCAO, montarVariacao } from '../utils/distorcao-idade-serie';

/**
 * As telas usam os tipos do front, mas os valores têm de ser os mesmos do contrato gerado do
 * OpenAPI da BE16/BE17. Se o back mudar um destes enums, `npm run generate:api` faz o build
 * quebrar aqui, em vez de a tela mandar um valor que a API recusa com 422.
 */
type MesmoConjunto<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Confere<T extends true> = T;
export type ContratoDistorcaoConfere = [
  Confere<MesmoConjunto<IndicadorDistorcao, IndicadorTdi>>,
  Confere<MesmoConjunto<DependenciaDistorcao, DependenciaTdi>>,
  Confere<MesmoConjunto<LocalizacaoDistorcao, LocalizacaoTdi>>,
  Confere<MesmoConjunto<EtapaDistorcao, EtapaTdi>>,
  Confere<MesmoConjunto<EstadoTaxaDistorcao, TaxaTdi['estado']>>,
];

const numeroValido = (valor: unknown): valor is number =>
  typeof valor === 'number' && Number.isFinite(valor);

/** Anos de `inicio` a `fim`, inclusive. */
export function anosDoIntervalo(inicio: number, fim: number): number[] {
  const anos: number[] = [];
  for (let ano = inicio; ano <= fim; ano++) anos.push(ano);
  return anos;
}

/**
 * Taxa da API (BE16 ou ponto da BE17) → model. Taxa ausente é `sem_registro`; `disponivel`
 * sem número válido vira `nao_informado`. Nenhuma ausência vira 0, e 0 continua 0.
 */
export function normalizarTaxa(
  dto: Pick<TaxaTdi, 'estado' | 'taxa_percentual'> | undefined,
): TaxaDistorcaoModel {
  if (!dto) return { valor: null, estado: 'sem_registro' };
  if (dto.estado === 'disponivel') {
    return numeroValido(dto.taxa_percentual)
      ? { valor: dto.taxa_percentual, estado: 'disponivel' }
      : { valor: null, estado: 'nao_informado' };
  }
  return { valor: null, estado: dto.estado === 'sem_registro' ? 'sem_registro' : 'nao_informado' };
}

/** URL vazia vira `null` (sem link na tela). */
export function mapFonteDistorcao(dto: FonteTdi): FonteDistorcaoModel {
  return {
    nome: dto.nome,
    url: dto.url || null,
    anosReferencia: [...(dto.anos_referencia ?? [])].sort((a, b) => a - b),
    dataCarga: dto.data_carga ?? null,
  };
}

export function mapMetodologiaDistorcao(dto: MetodologiaTdi): MetodologiaDistorcaoModel {
  return {
    versao: dto.versao,
    homologada: dto.homologada,
    definicao: dto.definicao,
    precisaoCasasDecimais:
      numeroValido(dto.precisao_casas_decimais) && dto.precisao_casas_decimais >= 0
        ? dto.precisao_casas_decimais
        : PRECISAO_PADRAO_DISTORCAO,
    avisos: [...(dto.avisos ?? [])],
  };
}

const dependenciaValida = (valor: string): DependenciaDistorcao =>
  DEPENDENCIAS_DISTORCAO.includes(valor as DependenciaDistorcao)
    ? (valor as DependenciaDistorcao)
    : 'Total';

const localizacaoValida = (valor: string): LocalizacaoDistorcao =>
  LOCALIZACOES_DISTORCAO.includes(valor as LocalizacaoDistorcao)
    ? (valor as LocalizacaoDistorcao)
    : 'Total';

/** Mantém a ordem canônica e só os valores conhecidos; lista vazia volta ao padrão. */
function filtrarConhecidos<T extends string>(
  canonicos: readonly T[],
  recebidos: readonly string[],
) {
  const conjunto = new Set(recebidos);
  const conhecidos = canonicos.filter((v) => conjunto.has(v));
  return conhecidos.length ? conhecidos : [...canonicos];
}

/** `GET /distorcao-idade-serie/filtros` (BE16) → catálogo dos seletores. */
export function mapFiltrosDistorcaoResponseToModel(
  dto: FiltrosTdiResponse,
  ficticio: boolean,
): CatalogoDistorcaoModel {
  const d = dto.data;
  const municipios = new Map(
    (d.municipios ?? []).map((m) => [
      m.co_municipio,
      { codigo: m.co_municipio, nome: m.no_municipio },
    ]),
  );
  const anos = [...new Set((d.anos ?? []).filter(Number.isInteger))].sort((a, b) => a - b);
  const chaves = new Set<string>((d.indicadores ?? []).map((i) => i.chave));
  const indicadores = CATALOGO_INDICADORES_DISTORCAO.filter((i) => chaves.has(i.chave));

  return {
    municipios: [...municipios.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    anos: anos.length ? anos : [...ANOS_DISTORCAO_PADRAO],
    dependencias: filtrarConhecidos(DEPENDENCIAS_DISTORCAO, d.dependencias ?? []),
    localizacoes: filtrarConhecidos(LOCALIZACOES_DISTORCAO, d.localizacoes ?? []),
    indicadores: indicadores.length ? indicadores : [...CATALOGO_INDICADORES_DISTORCAO],
    fonte: mapFonteDistorcao(d.fonte),
    ficticio,
  };
}

/**
 * Respostas da BE17 (`GET /distorcao-idade-serie/municipios/{co}/serie-temporal`), uma por
 * indicador do mesmo recorte → model. Garante um ponto por ano do intervalo (ano ausente =
 * `sem_registro`), séries na ordem do catálogo e variação só quando os dois extremos têm taxa.
 * Município, período, fonte e metodologia vêm da primeira resposta: na BE17 eles dependem só
 * do município e do período (a data de carga é por município e ano), iguais em todas.
 */
export function mapSerieTemporalDistorcaoResponseToModel(
  respostas: readonly SerieTemporalTdiResponse[],
  ficticio: boolean,
): SerieTemporalDistorcaoModel {
  if (respostas.length === 0) {
    throw new Error('A análise temporal precisa de pelo menos uma resposta da BE17.');
  }
  const d = respostas[0].data;
  const anos = anosDoIntervalo(d.filtros.ano_inicio, d.filtros.ano_fim);
  const metodologia = mapMetodologiaDistorcao(d.metodologia);
  const porChave = new Map<string, SerieTemporalTdiResponse['data']>(
    respostas.map((r) => [r.data.filtros.serie, r.data]),
  );

  const series = CATALOGO_INDICADORES_DISTORCAO.filter((i) => porChave.has(i.chave)).map(
    (indicador) => {
      const dados = porChave.get(indicador.chave)!;
      const porAno = new Map(dados.serie.map((p) => [p.ano, p.taxa]));
      const pontos: PontoDistorcaoModel[] = anos.map((ano) => ({
        ano,
        ...normalizarTaxa(porAno.get(ano)),
      }));
      const informado =
        dados.variacao.estado === 'disponivel' && numeroValido(dados.variacao.pontos_percentuais)
          ? dados.variacao.pontos_percentuais
          : null;
      return {
        indicador,
        pontos,
        variacao: montarVariacao(
          pontos,
          anos[0],
          anos[anos.length - 1],
          informado,
          metodologia.precisaoCasasDecimais,
        ),
      };
    },
  );

  return {
    municipio: { codigo: d.municipio.co_municipio, nome: d.municipio.no_municipio },
    recorte: {
      anoInicio: d.filtros.ano_inicio,
      anoFim: d.filtros.ano_fim,
      dependencia: dependenciaValida(d.filtros.dependencia),
      localizacao: localizacaoValida(d.filtros.localizacao),
      indicadores: series.map((s) => s.indicador.chave),
    },
    anos,
    series,
    fonte: mapFonteDistorcao(d.fonte),
    metodologia,
    ficticio,
  };
}

/**
 * `GET /distorcao-idade-serie/municipios/{co}` (BE16) → model. Devolve as 17 medidas na
 * ordem do catálogo; medida que não vier na resposta é `sem_registro`, nunca 0.
 */
export function mapVisaoGeralDistorcaoResponseToModel(
  dto: VisaoGeralTdiResponse,
  ficticio = false,
): VisaoGeralDistorcaoModel {
  const d = dto.data;
  const porChave = new Map(d.taxas.map((t) => [t.indicador as string, t]));
  return {
    municipio: { codigo: d.municipio.co_municipio, nome: d.municipio.no_municipio },
    ano: d.filtros.ano,
    dependencia: dependenciaValida(d.filtros.dependencia),
    localizacao: localizacaoValida(d.filtros.localizacao),
    taxas: CATALOGO_INDICADORES_DISTORCAO.map((indicador) => ({
      indicador,
      ...normalizarTaxa(porChave.get(indicador.chave)),
    })),
    fonte: mapFonteDistorcao(d.fonte),
    metodologia: mapMetodologiaDistorcao(d.metodologia),
    ficticio,
  };
}

/** Mensagens de erro da REQ08 §2.5. */
export const MENSAGENS_ERRO_DISTORCAO = {
  naoEncontrado: 'Município ou recorte não encontrado na base de Distorção Idade-Série.',
  requisicao: 'Falha na requisição. Por favor, tente novamente.',
  fonte: 'Erro ao carregar os dados. A fonte de dados está indisponível.',
} as const;

/** Erro HTTP da BE16 → código estável e mensagem da REQ08 (404, 422, 500/503). */
export function mapErroVisaoGeralDistorcao(erro: unknown): ErroComparacaoMunicipioModel {
  const { codigo } = mapComparacaoEscolaMunicipioErro(erro, 'municipio');
  const mensagem =
    codigo === 'not_found'
      ? MENSAGENS_ERRO_DISTORCAO.naoEncontrado
      : codigo === 'validation_error'
        ? MENSAGENS_ERRO_DISTORCAO.requisicao
        : MENSAGENS_ERRO_DISTORCAO.fonte;
  return { codigo, mensagem };
}

/**
 * FE20: junta as respostas da BE17 (uma por item, na ordem dos itens) numa comparação.
 * Item sem a série pedida aparece com todos os anos `sem_registro`, nunca com zero.
 */
export function mapComparacaoDistorcao(
  consulta: ConsultaComparacaoDistorcao,
  respostas: readonly SerieTemporalDistorcaoModel[],
): ComparacaoDistorcaoModel {
  const indicador = infoIndicadorDistorcao(consulta.indicador) ?? CATALOGO_INDICADORES_DISTORCAO[0];
  const anos = anosDoIntervalo(consulta.anoInicio, consulta.anoFim);
  const primeira = respostas[0];
  const casas = primeira?.metodologia.precisaoCasasDecimais ?? PRECISAO_PADRAO_DISTORCAO;

  const series = consulta.itens.map((item, i) => {
    const resposta = respostas[i];
    const serie = resposta?.series.find((s) => s.indicador.chave === consulta.indicador);
    const pontos: PontoDistorcaoModel[] =
      serie?.pontos ?? anos.map((ano) => ({ ano, valor: null, estado: 'sem_registro' as const }));
    return {
      item,
      municipio: resposta?.municipio ?? { codigo: item.coMunicipio, nome: item.rotulo },
      pontos,
      variacao:
        serie?.variacao ?? montarVariacao(pontos, anos[0], anos[anos.length - 1], null, casas),
    };
  });

  return {
    modo: consulta.modo,
    indicador,
    anos,
    series,
    fonte: primeira?.fonte ?? { nome: '', url: null, anosReferencia: [], dataCarga: null },
    metodologia: primeira?.metodologia ?? {
      versao: '',
      homologada: false,
      definicao: '',
      precisaoCasasDecimais: PRECISAO_PADRAO_DISTORCAO,
      avisos: [],
    },
    ficticio: respostas.some((r) => r.ficticio),
  };
}
