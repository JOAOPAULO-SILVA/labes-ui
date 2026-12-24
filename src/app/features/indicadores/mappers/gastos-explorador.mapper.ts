import {
  ComparacaoMunicipalGastosResponseDto,
  ContaComparacaoGastosDto,
  EstadoFonteDespesaDto,
  EstadoParticipacaoDto,
  ReferenciaComparacaoGastosDto,
} from '../models/gastos-explorador.contrato';
import {
  CelulasExploradorModel,
  DisponibilidadeExplorador,
  EstadoReferenciaExplorador,
  ExploradorGastosModel,
  MediaExploradorModel,
  MedidaExplorador,
  SerieExploradorModel,
  ValorExploradorModel,
} from '../models/gastos-explorador.models';
import { ErroComparacaoMunicipioModel } from '../models/infraestrutura.models';
import { mapErroGastos } from './gastos-educacao.mapper';

/** Nome do município pelo código IBGE (a resposta traz só os códigos dos pares). */
export type NomeMunicipio = (codigo: number) => string;

type Data = ComparacaoMunicipalGastosResponseDto['data'];

const ESTADOS_FONTE: ReadonlySet<string> = new Set<EstadoFonteDespesaDto>([
  'declarado',
  'sem_linha',
  'estagio_indisponivel',
  'sem_valor',
  'anexo_sem_linhas',
  'sem_registro',
]);

/** Estados da participação na BE22; `disponivel` é o `declarado` do model. */
const ESTADOS_PARTICIPACAO: Readonly<Record<EstadoParticipacaoDto, DisponibilidadeExplorador>> = {
  disponivel: 'declarado',
  nao_aplicavel: 'nao_aplicavel',
  sem_linha: 'sem_linha',
  estagio_indisponivel: 'estagio_indisponivel',
  sem_valor: 'sem_valor',
  anexo_sem_linhas: 'anexo_sem_linhas',
  sem_registro: 'sem_registro',
  total_ausente: 'total_ausente',
  total_nao_positivo: 'total_nao_positivo',
};

const ESTADOS_REFERENCIA: ReadonlySet<string> = new Set<EstadoReferenciaExplorador>([
  'completa',
  'parcial',
  'par_unico_baixa_cobertura',
  'sem_pares_territoriais',
  'sem_pares_com_dados_validos',
  'sem_dados_validos',
  'nao_aplicavel',
]);

/** Estados de média sem valor que explicam a própria ausência. */
const MEDIAS_SEM_VALOR: ReadonlySet<EstadoReferenciaExplorador> = new Set([
  'nao_aplicavel',
  'sem_pares_territoriais',
  'sem_pares_com_dados_validos',
  'sem_dados_validos',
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
function mapValor(
  conta: ContaComparacaoGastosDto | undefined,
  medida: MedidaExplorador,
): ValorExploradorModel {
  if (!conta) return { valor: null, disponibilidade: 'sem_registro' };
  const disponibilidade: DisponibilidadeExplorador =
    medida === 'valor'
      ? ESTADOS_FONTE.has(conta.estado_fonte)
        ? conta.estado_fonte
        : 'sem_registro'
      : (ESTADOS_PARTICIPACAO[conta.estado_participacao] ?? 'sem_registro');
  if (disponibilidade !== 'declarado') return { valor: null, disponibilidade };
  const valor = mapNumero(
    medida === 'valor' ? conta.valor_municipal_brl : conta.participacao_municipal_percentual,
  );
  return valor === null ? { valor, disponibilidade: 'sem_valor' } : { valor, disponibilidade };
}

/** Média sem valor nunca fica com estado de média calculada. */
function mapMedia(
  ref: ReferenciaComparacaoGastosDto | undefined,
  medida: MedidaExplorador,
): MediaExploradorModel {
  if (!ref) return { valor: null, estado: 'sem_pares_com_dados_validos', comDado: 0, possiveis: 0 };
  const porValor = medida === 'valor';
  const bruto = porValor ? ref.disponibilidade_valor : ref.disponibilidade_participacao;
  const estado: EstadoReferenciaExplorador = ESTADOS_REFERENCIA.has(bruto)
    ? bruto
    : 'sem_pares_com_dados_validos';
  const valor = mapNumero(porValor ? ref.media_valor_brl : ref.media_participacao_percentual);
  const comDado =
    (porValor ? ref.municipios_validos_valor : ref.municipios_validos_participacao) ?? 0;
  const possiveis = Math.max(ref.denominador_municipios ?? 0, comDado);
  if (valor === null) {
    return {
      valor,
      estado: MEDIAS_SEM_VALOR.has(estado) ? estado : 'sem_pares_com_dados_validos',
      comDado: 0,
      possiveis,
    };
  }
  return { valor, estado, comDado, possiveis };
}

/** Os dois municípios na ordem pedida (`a` é o principal), mesmo que a resposta inverta. */
function municipiosDaResposta(d: Data, principal: number, comparado: number) {
  const porCodigo = (co: number) => d.municipios.find((m) => m.municipio.co_municipio === co);
  const a = porCodigo(principal) ?? d.municipios[0];
  const b = porCodigo(comparado) ?? d.municipios[1];
  if (!a || !b) throw new Error('A comparação municipal veio sem os dois municípios.');
  return { a, b };
}

/** As células de uma conta: os dois municípios e as médias do principal. */
function mapCelulas(
  contaA: ContaComparacaoGastosDto | undefined,
  contaB: ContaComparacaoGastosDto | undefined,
  medida: MedidaExplorador,
): CelulasExploradorModel {
  return {
    principal: mapValor(contaA, medida),
    comparado: mapValor(contaB, medida),
    regional: mapMedia(contaA?.referencia_regional, medida),
    sie: mapMedia(contaA?.referencia_sie, medida),
  };
}

/** "DCA-Anexo I-E" → "I-E", como as demais telas de gastos mostram o anexo. */
const anexoCurto = (anexo: string): string => anexo.replace(/^DCA-Anexo\s*/i, '');

function mapContexto(
  respostas: readonly Data[],
  principal: number,
  comparado: number,
  medida: MedidaExplorador,
  ficticio: boolean,
  nome: NomeMunicipio,
) {
  const d = respostas[0];
  const { a, b } = municipiosDaResposta(d, principal, comparado);
  // A resposta não lista os pares possíveis: ficam os que entraram em alguma média regional.
  const regionais = respostas.flatMap(
    (r) => municipiosDaResposta(r, principal, comparado).a.contas,
  );
  const pares = new Set(
    regionais.flatMap((c) => c.referencia_regional.municipios_considerados_valor),
  );
  pares.delete(a.municipio.co_municipio);
  const totalPares = Math.max(
    pares.size,
    ...regionais.map((c) => c.referencia_regional.denominador_municipios),
  );
  const datas = regionais.map((c) => c.data_carga).filter((x): x is string => !!x);
  return {
    medida,
    principal: { codigo: a.municipio.co_municipio, nome: a.municipio.no_municipio },
    comparado: { codigo: b.municipio.co_municipio, nome: b.municipio.no_municipio },
    regiao: {
      codigo: a.municipio.co_regiao_imediata,
      nome: a.municipio.no_regiao_imediata,
      pares: [...pares]
        .map((codigo) => ({ codigo, nome: nome(codigo) || `Município ${codigo}` }))
        .sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR')),
      totalPares,
    },
    municipiosSie: Math.max(0, ...a.contas.map((c) => c.referencia_sie.denominador_municipios)),
    fonte: {
      nome: d.fonte.nome,
      anexo: anexoCurto(d.fonte.anexo),
      dataCarga: datas.length ? datas.sort().at(-1)! : null,
    },
    estagio: d.estagio,
    recorteContabil: d.recorte_contabil,
    ficticio,
  };
}

/** Tabela do explorador (FE25): função 12 e subfunções, sem contas repetidas. */
export function mapExploradorGastos(
  dto: ComparacaoMunicipalGastosResponseDto,
  consulta: { principal: number; comparado: number; medida: MedidaExplorador },
  ficticio: boolean,
  nome: NomeMunicipio,
): ExploradorGastosModel {
  const d = dto.data;
  const { principal, comparado, medida } = consulta;
  const { a, b } = municipiosDaResposta(d, principal, comparado);
  const vistas = new Set<string>();
  const linhas = a.contas
    .filter((c) => !vistas.has(c.conta) && vistas.add(c.conta))
    .map((c) => ({
      conta: c.conta,
      nome: c.classificacao,
      // As subfunções ficam sob a função 12 quando ela veio na resposta.
      contaPai: c.conta !== '12' && vistas.has('12') ? '12' : null,
      ...mapCelulas(
        c,
        b.contas.find((x) => x.conta === c.conta),
        medida,
      ),
    }));
  return {
    ...mapContexto([d], principal, comparado, medida, ficticio, nome),
    ano: d.exercicio,
    linhas,
  };
}

/**
 * Série da evolução comparada (FE26): a BE22 traz um exercício por chamada, então a série junta
 * as respostas de cada ano. Um ponto por ano, em ordem crescente, sem repetição.
 */
export function mapSerieExplorador(
  respostas: readonly ComparacaoMunicipalGastosResponseDto[],
  consulta: { principal: number; comparado: number; medida: MedidaExplorador; conta: string },
  ficticio: boolean,
  nome: NomeMunicipio,
): SerieExploradorModel {
  const { principal, comparado, medida, conta } = consulta;
  const porAno = new Map<number, Data>();
  for (const r of respostas)
    if (!porAno.has(r.data.exercicio)) porAno.set(r.data.exercicio, r.data);
  const anos = [...porAno.values()].sort((x, y) => x.exercicio - y.exercicio);
  if (anos.length === 0) throw new Error('A série veio sem exercícios.');
  const pontos = anos.map((d) => {
    const { a, b } = municipiosDaResposta(d, principal, comparado);
    return {
      ano: d.exercicio,
      ...mapCelulas(
        a.contas.find((c) => c.conta === conta),
        b.contas.find((c) => c.conta === conta),
        medida,
      ),
    };
  });
  const classificacao = anos
    .flatMap((d) => d.municipios.flatMap((m) => m.contas))
    .find((c) => c.conta === conta)?.classificacao;
  return {
    ...mapContexto(anos, principal, comparado, medida, ficticio, nome),
    conta,
    classificacao: classificacao ?? conta,
    pontos,
  };
}

/** Mesmos códigos e textos das demais consultas de gastos (404 = município não encontrado). */
export function mapErroExplorador(erro: unknown): ErroComparacaoMunicipioModel {
  return mapErroGastos(erro);
}
