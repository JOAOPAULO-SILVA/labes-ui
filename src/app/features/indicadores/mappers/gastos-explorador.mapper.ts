import {
  DisponibilidadeExploradorDto,
  EstadoReferenciaExploradorDto,
  ExploradorGastosResponseDto,
  MediaReferenciaExploradorDto,
  PontoSerieExploradorDto,
  SerieExploradorGastosResponseDto,
  ValorMunicipioExploradorDto,
} from '../models/gastos-explorador.contrato';
import {
  CelulasExploradorModel,
  DisponibilidadeExplorador,
  EstadoReferenciaExplorador,
  ExploradorGastosModel,
  MediaExploradorModel,
  SerieExploradorModel,
  ValorExploradorModel,
} from '../models/gastos-explorador.models';
import { ErroComparacaoMunicipioModel } from '../models/infraestrutura.models';
import { mapErroGastos } from './gastos-educacao.mapper';

/** Nome do município pelo código IBGE (a resposta traz só os códigos dos pares). */
export type NomeMunicipio = (codigo: number) => string;

const DISPONIBILIDADES: ReadonlySet<string> = new Set<DisponibilidadeExplorador>([
  'declarado',
  'sem_linha',
  'sem_valor',
  'anexo_sem_linhas',
  'sem_registro',
  'estagio_indisponivel',
  'total_ausente',
  'total_nao_positivo',
  'nao_aplicavel',
]);

const ESTADOS_REFERENCIA: ReadonlySet<string> = new Set<EstadoReferenciaExplorador>([
  'completa',
  'parcial',
  'par_unico_baixa_cobertura',
  'sem_pares_territoriais',
  'sem_pares_com_dados_validos',
  'nao_aplicavel',
]);

function mapNumero(valor: string | null | undefined): number | null {
  if (valor === null || valor === undefined || valor.trim() === '') return null;
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

/**
 * Valor só vale com `declarado`; declarado sem número válido vira "sem valor". Um estado
 * desconhecido (versão nova da API) é tratado como ausência sem registro, nunca como zero.
 */
function mapValor(dto: ValorMunicipioExploradorDto | undefined): ValorExploradorModel {
  if (!dto) return { valor: null, disponibilidade: 'sem_registro' };
  const conhecida: DisponibilidadeExploradorDto = DISPONIBILIDADES.has(dto.disponibilidade)
    ? dto.disponibilidade
    : 'sem_registro';
  if (conhecida !== 'declarado') return { valor: null, disponibilidade: conhecida };
  const valor = mapNumero(dto.valor);
  return valor === null
    ? { valor, disponibilidade: 'sem_valor' }
    : { valor, disponibilidade: conhecida };
}

/** Média sem valor nunca fica com estado de média calculada. */
function mapMedia(dto: MediaReferenciaExploradorDto | undefined): MediaExploradorModel {
  if (!dto) return { valor: null, estado: 'sem_pares_com_dados_validos', comDado: 0, possiveis: 0 };
  const valor = mapNumero(dto.valor);
  const estado: EstadoReferenciaExploradorDto = ESTADOS_REFERENCIA.has(dto.estado)
    ? dto.estado
    : 'sem_pares_com_dados_validos';
  const comDado = new Set(dto.municipios_considerados ?? []).size;
  const possiveis = Math.max(dto.municipios_possiveis ?? 0, comDado);
  if (valor === null) {
    const semValor = estado === 'nao_aplicavel' || estado === 'sem_pares_territoriais';
    return {
      valor,
      estado: semValor ? estado : 'sem_pares_com_dados_validos',
      comDado: 0,
      possiveis,
    };
  }
  return { valor, estado, comDado, possiveis };
}

/** As células de uma linha ou de um ano, sempre na ordem principal, comparado. */
function mapCelulas(
  dto: Pick<PontoSerieExploradorDto, 'municipios' | 'media_regional' | 'media_sie'>,
  principal: number,
  comparado: number,
): CelulasExploradorModel {
  const doMunicipio = (co: number) => dto.municipios.find((m) => m.co_municipio === co);
  return {
    principal: mapValor(doMunicipio(principal)),
    comparado: mapValor(doMunicipio(comparado)),
    regional: mapMedia(dto.media_regional),
    sie: mapMedia(dto.media_sie),
  };
}

type ContextoDto = ExploradorGastosResponseDto['data'] | SerieExploradorGastosResponseDto['data'];

function mapContexto(d: ContextoDto, ficticio: boolean, nome: NomeMunicipio) {
  const principal = d.municipio_principal.co_municipio;
  return {
    principal: { codigo: principal, nome: d.municipio_principal.no_municipio },
    comparado: {
      codigo: d.municipio_comparado.co_municipio,
      nome: d.municipio_comparado.no_municipio,
    },
    regiao: {
      codigo: d.regiao_imediata.co_regiao_imediata,
      nome: d.regiao_imediata.no_regiao_imediata,
      pares: [...new Set(d.regiao_imediata.pares_possiveis)]
        .filter((co) => co !== principal)
        .map((codigo) => ({ codigo, nome: nome(codigo) || `Município ${codigo}` }))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    },
    municipiosSie: d.municipios_sie,
    fonte: { nome: d.fonte.nome, anexo: d.fonte.anexo, dataCarga: d.fonte.data_carga ?? null },
    estagio: d.fonte.estagio,
    recorteContabil: d.fonte.recorte_contabil,
    ficticio,
  };
}

/** Tabela do explorador (FE25): função 12 e subfunções, sem contas repetidas. */
export function mapExploradorGastos(
  dto: ExploradorGastosResponseDto,
  ficticio: boolean,
  nome: NomeMunicipio,
): ExploradorGastosModel {
  const d = dto.data;
  const principal = d.municipio_principal.co_municipio;
  const comparado = d.municipio_comparado.co_municipio;
  const vistas = new Set<string>();
  const linhas = d.linhas
    .filter((l) => !vistas.has(l.conta) && vistas.add(l.conta))
    .map((l) => ({
      conta: l.conta,
      nome: l.nome,
      // Subfunção cuja agregadora não veio na resposta fica no primeiro nível.
      contaPai: l.conta_pai !== null && vistas.has(l.conta_pai) ? l.conta_pai : null,
      ...mapCelulas(l, principal, comparado),
    }));
  return {
    ...mapContexto(d, ficticio, nome),
    medida: d.filtros.medida,
    ano: d.filtros.ano,
    linhas,
  };
}

/** Série da evolução comparada (FE26): um ponto por ano, em ordem crescente, sem repetição. */
export function mapSerieExplorador(
  dto: SerieExploradorGastosResponseDto,
  ficticio: boolean,
  nome: NomeMunicipio,
): SerieExploradorModel {
  const d = dto.data;
  const principal = d.municipio_principal.co_municipio;
  const comparado = d.municipio_comparado.co_municipio;
  const porAno = new Map<number, PontoSerieExploradorDto>();
  for (const p of d.pontos) if (!porAno.has(p.ano)) porAno.set(p.ano, p);
  const pontos = [...porAno.values()]
    .sort((a, b) => a.ano - b.ano)
    .map((p) => ({ ano: p.ano, ...mapCelulas(p, principal, comparado) }));
  return {
    ...mapContexto(d, ficticio, nome),
    medida: d.filtros.medida,
    conta: d.classificacao.conta,
    classificacao: d.classificacao.nome,
    pontos,
  };
}

/** Mesmos códigos e textos das demais consultas de gastos (404 = município não encontrado). */
export function mapErroExplorador(erro: unknown): ErroComparacaoMunicipioModel {
  return mapErroGastos(erro);
}
