/**
 * Funções de tela do explorador de despesas (FE25 #118, H4 #110). São puras e trabalham com os
 * models (nunca com a resposta da API). Os textos seguem os critérios da #110, da #117 e da
 * #118 e as regras da DAD15 (#114); não há especificação de requisitos para o explorador.
 */
import {
  ANOS_EXPLORADOR,
  DisponibilidadeExplorador,
  ExploradorGastosModel,
  LinhaExploradorModel,
  MEDIDAS_EXPLORADOR,
  MediaExploradorModel,
  MedidaExplorador,
  REFERENCIAS_EXPLORADOR,
  ReferenciaExplorador,
  ValorExploradorModel,
} from '../../../models/gastos-explorador.models';
import {
  formatarDataCarga,
  formatarMoeda,
  formatarPercentual,
  rotuloEstagio,
} from '../consulta-anual-page/consulta-anual-gastos';

/** Subfunções declaradas por menos da metade dos 22 municípios (matriz da DAD16, 2022–2025). */
export const CONTAS_COBERTURA_PARCIAL: ReadonlySet<string> = new Set([
  '12.362',
  '12.364',
  '12.367',
]);

export const TEXTOS_EXPLORADOR_GASTOS = {
  titulo: 'Gastos com Educação • Explorador de despesas',
  subtitulo:
    'Compare a despesa de dois municípios com a média da região imediata e a média do SIE, na função Educação e nas subfunções de ensino.',
  avisoFicticio:
    'A consulta comparativa (BE22, #117) já está no labes-api, mas ainda não foi conferida no ambiente publicado: esta prévia usa dados simulados no formato da BE22. Os valores municipais reproduzem a matriz da DAD16 e as médias seguem as regras da BE22, calculadas no navegador. Há casos fictícios: zero em Abaetetuba e lacuna em Castanhal em 2023 e falha em Breves em 2022. Não use como dado oficial.',
  filtros: {
    grupoMunicipios: 'Municípios comparados',
    principal: 'Município principal',
    principalPlaceholder: 'Selecione um município',
    principalDica: 'A média regional usa os demais municípios do SIE na região imediata dele.',
    comparado: 'Comparar com',
    comparadoPlaceholder: 'Selecione o segundo município',
    grupoConsulta: 'Exercício, medida e referência',
    ano: 'Exercício',
    medida: 'Medida',
    referencia: 'Referência territorial',
    referenciaDica: 'Destacada na tabela e usada na evolução temporal.',
  },
  busca: {
    rotulo: 'Buscar classificação',
    placeholder: 'Ex.: 361 ou Ensino Médio',
    dica: 'Filtra a tabela pelo nome ou pelo código da conta.',
    vazio: (termo: string) => `Nenhuma classificação encontrada para "${termo}".`,
  },
  inicial: 'Selecione dois municípios e clique em "Aplicar" para comparar as despesas.',
  carregando: 'Carregando a comparação…',
  tituloTabela: 'Despesas por função e subfunção',
  colunas: {
    classificacao: 'Classificação',
    regional: 'Média regional',
    sie: 'Média do SIE',
  },
  referenciaEscolhida: 'Referência escolhida',
  expandir: (nome: string) => `Expandir as subfunções de ${nome}`,
  recolher: (nome: string) => `Recolher as subfunções de ${nome}`,
  codigoConta: (conta: string, temPai: boolean) =>
    temPai ? `Subfunção ${conta}` : `Função ${conta}`,
  semInformacao: 'Sem informação',
  semReferencia: 'Sem referência',
  naoSeAplica: 'Não se aplica',
  baseParticipacoes: 'Base das participações',
  zeroDeclarado: 'Zero declarado',
  /** Motivo da ausência de valor municipal, pela disponibilidade da célula. */
  motivos: {
    sem_linha: 'Conta não declarada no exercício',
    sem_valor: 'Conta sem valor publicado',
    anexo_sem_linhas: 'Anexo I-E sem dados no exercício',
    sem_registro: 'Sem registro na carga',
    estagio_indisponivel: 'Estágio não publicado para a conta',
    total_ausente: 'Total da função 12 ausente: sem participação',
    total_nao_positivo: 'Total da função 12 não positivo: sem participação',
  },
  coberturaParcial:
    'Ensino Médio, Ensino Superior e Educação Especial têm cobertura parcial na DCA: menos da metade dos municípios declara essas subfunções, então as médias reúnem poucos municípios.',
  comoInterpretar:
    'Os valores são despesas liquidadas em reais nominais, sem correção pela inflação. A participação é a despesa da subfunção dividida pelo total oficial da função Educação (12) do mesmo município e exercício; a média de participação é a média das participações de cada município, não a razão entre somas. As barras comparam os quatro valores de cada linha entre si. "Sem informação" e "Sem referência" indicam ausência na fonte e não equivalem a zero; a contagem sob cada média mostra quantos municípios entraram no cálculo.',
  novidades:
    'Por enquanto o explorador mostra só despesas liquidadas, na função 12 e nas seis subfunções de ensino. Os estágios empenhado e pago e o valor por habitante entram depois da homologação das bases (DAD16 e DAD17).',
} as const;

export interface OpcaoExplorador<T> {
  label: string;
  value: T;
}

/** Mais recente primeiro. */
export const OPCOES_ANO_EXPLORADOR: readonly OpcaoExplorador<number>[] = [...ANOS_EXPLORADOR]
  .reverse()
  .map((ano) => ({ label: String(ano), value: ano }));

export const OPCOES_MEDIDA_EXPLORADOR: readonly OpcaoExplorador<MedidaExplorador>[] = (
  Object.entries(MEDIDAS_EXPLORADOR) as [MedidaExplorador, string][]
).map(([value, label]) => ({ label, value }));

export const OPCOES_REFERENCIA_EXPLORADOR: readonly OpcaoExplorador<ReferenciaExplorador>[] = [
  { label: 'Média regional (região imediata)', value: 'regional' },
  { label: 'Média do SIE', value: 'sie' },
];

/** R$ com duas casas ou percentual com duas casas, conforme a medida. */
export function formatarValorExplorador(valor: number, medida: MedidaExplorador): string {
  return medida === 'valor' ? formatarMoeda(valor) : formatarPercentual(valor);
}

const municipios = (n: number): string => (n === 1 ? 'município' : 'municípios');

/** Só a primeira letra: preserva siglas como "I-E". */
const minusculaInicial = (texto: string): string => texto.charAt(0).toLowerCase() + texto.slice(1);

/** "A", "A e B", "A, B e C". */
export const listarItens = (itens: readonly (string | number)[]): string =>
  itens.length <= 1 ? itens.join('') : `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`;

/** Quantos municípios entraram na média e por que ela pode faltar. */
export function descreverCoberturaReferencia(media: MediaExploradorModel): string {
  const { comDado, possiveis } = media;
  switch (media.estado) {
    case 'nao_aplicavel':
      return TEXTOS_EXPLORADOR_GASTOS.baseParticipacoes;
    case 'sem_pares_territoriais':
      return 'Sem outros municípios do SIE na região';
    case 'sem_pares_com_dados_validos':
    case 'sem_dados_validos':
      if (possiveis === 1) return 'O único município do grupo não tem dado';
      return possiveis
        ? `Nenhum dos ${possiveis} municípios com dado`
        : 'Nenhum município com dado';
    case 'par_unico_baixa_cobertura':
      return `1 de ${possiveis} ${municipios(possiveis)} com dado · baixa cobertura`;
    default:
      return `${comDado} de ${possiveis} ${municipios(possiveis)} com dado`;
  }
}

/** Por que a célula municipal não tem valor (ou `null` quando tem). */
export function motivoAusencia(disponibilidade: DisponibilidadeExplorador): string | null {
  if (disponibilidade === 'declarado') return null;
  if (disponibilidade === 'nao_aplicavel') return TEXTOS_EXPLORADOR_GASTOS.baseParticipacoes;
  return TEXTOS_EXPLORADOR_GASTOS.motivos[disponibilidade];
}

/** Minúsculas e sem acentos, para a busca aceitar "medio" e "Médio". */
export function normalizarBusca(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** A busca casa com o nome, com o código ("361", "12.361") ou com os dois ("12.361 ensino"). */
export function classificacaoCasa(
  linha: Pick<LinhaExploradorModel, 'conta' | 'nome'>,
  busca: string,
): boolean {
  const termo = normalizarBusca(busca);
  if (!termo) return true;
  const nome = normalizarBusca(linha.nome);
  return (
    nome.includes(termo) || linha.conta.includes(termo) || `${linha.conta} ${nome}`.includes(termo)
  );
}

export interface CelulaTabelaExplorador {
  /** Nome da coluna, repetido no modo empilhado (celular). */
  rotulo: string;
  texto: string;
  observacao: string | null;
  /** Sem valor: a célula fica esmaecida e sem barra. */
  ausente: boolean;
  /** Largura da barra em % do maior valor da linha; `null` sem valor. Zero tem barra vazia. */
  barra: number | null;
}

export interface LinhaTabelaExplorador {
  conta: string;
  nome: string;
  codigo: string;
  nivel: 0 | 1;
  /** Agregadora com subfunções: mostra o botão de expandir e recolher. */
  alternavel: boolean;
  expandida: boolean;
  /** Ids das linhas filhas, para `aria-controls`. */
  idsFilhas: string;
  /** Subfunção de uma agregadora recolhida: continua no DOM, mas oculta. */
  oculta: boolean;
  celulas: CelulaTabelaExplorador[];
}

export const idLinhaExplorador = (conta: string): string =>
  `explorador-linha-${conta.replace(/\W/g, '-')}`;

function larguraBarra(valor: number | null, maximo: number): number | null {
  if (valor === null) return null;
  if (maximo <= 0) return 0;
  return Math.max(0, Math.min(100, (valor / maximo) * 100));
}

function celulaMunicipal(
  v: ValorExploradorModel,
  medida: MedidaExplorador,
  rotulo: string,
  maximo: number,
): CelulaTabelaExplorador {
  const t = TEXTOS_EXPLORADOR_GASTOS;
  if (v.valor === null) {
    return {
      rotulo,
      texto: v.disponibilidade === 'nao_aplicavel' ? t.naoSeAplica : t.semInformacao,
      observacao: motivoAusencia(v.disponibilidade),
      ausente: true,
      barra: null,
    };
  }
  return {
    rotulo,
    texto: formatarValorExplorador(v.valor, medida),
    observacao: v.valor === 0 ? t.zeroDeclarado : null,
    ausente: false,
    barra: larguraBarra(v.valor, maximo),
  };
}

function celulaReferencia(
  m: MediaExploradorModel,
  medida: MedidaExplorador,
  rotulo: string,
  maximo: number,
): CelulaTabelaExplorador {
  const t = TEXTOS_EXPLORADOR_GASTOS;
  return {
    rotulo,
    texto:
      m.valor !== null
        ? formatarValorExplorador(m.valor, medida)
        : m.estado === 'nao_aplicavel'
          ? t.naoSeAplica
          : t.semReferencia,
    observacao: descreverCoberturaReferencia(m),
    ausente: m.valor === null,
    barra: larguraBarra(m.valor, maximo),
  };
}

function celulasDaLinha(
  l: LinhaExploradorModel,
  e: ExploradorGastosModel,
): CelulaTabelaExplorador[] {
  const valores = [l.principal.valor, l.comparado.valor, l.regional.valor, l.sie.valor].filter(
    (v): v is number => v !== null,
  );
  const maximo = valores.length ? Math.max(...valores) : 0;
  const c = TEXTOS_EXPLORADOR_GASTOS.colunas;
  return [
    celulaMunicipal(l.principal, e.medida, e.principal.nome, maximo),
    celulaMunicipal(l.comparado, e.medida, e.comparado.nome, maximo),
    celulaReferencia(l.regional, e.medida, c.regional, maximo),
    celulaReferencia(l.sie, e.medida, c.sie, maximo),
  ];
}

export interface OpcoesTabelaExplorador {
  busca: string;
  /** Agregadoras recolhidas pelo usuário (sem busca). */
  recolhidas: ReadonlySet<string>;
}

/**
 * Linhas na ordem de exibição: cada agregadora seguida das subfunções. Sem busca, as subfunções
 * de uma agregadora recolhida ficam ocultas. Com busca, aparecem só as contas que casam e a
 * agregadora delas, como contexto; o botão de recolher some enquanto a busca está ativa.
 */
export function montarLinhasExplorador(
  e: ExploradorGastosModel,
  { busca, recolhidas }: OpcoesTabelaExplorador,
): LinhaTabelaExplorador[] {
  const buscando = normalizarBusca(busca) !== '';
  const linhas: LinhaTabelaExplorador[] = [];
  for (const raiz of e.linhas.filter((l) => l.contaPai === null)) {
    const filhas = e.linhas.filter((l) => l.contaPai === raiz.conta);
    const filhasVisiveis = buscando ? filhas.filter((f) => classificacaoCasa(f, busca)) : filhas;
    if (buscando && !classificacaoCasa(raiz, busca) && filhasVisiveis.length === 0) continue;

    const expandida = buscando || !recolhidas.has(raiz.conta);
    linhas.push({
      conta: raiz.conta,
      nome: raiz.nome,
      codigo: TEXTOS_EXPLORADOR_GASTOS.codigoConta(raiz.conta, false),
      nivel: 0,
      alternavel: !buscando && filhas.length > 0,
      expandida,
      idsFilhas: filhas.map((f) => idLinhaExplorador(f.conta)).join(' '),
      oculta: false,
      celulas: celulasDaLinha(raiz, e),
    });
    for (const filha of filhasVisiveis) {
      linhas.push({
        conta: filha.conta,
        nome: filha.nome,
        codigo: TEXTOS_EXPLORADOR_GASTOS.codigoConta(filha.conta, true),
        nivel: 1,
        alternavel: false,
        expandida: false,
        idsFilhas: '',
        oculta: !expandida,
        celulas: celulasDaLinha(filha, e),
      });
    }
  }
  return linhas;
}

/** Legenda da tabela: exercício, medida (unidade) e os dois municípios. */
export function legendaTabelaExplorador(e: ExploradorGastosModel): string {
  return [
    `Exercício ${e.ano}`,
    MEDIDAS_EXPLORADOR[e.medida],
    `${e.principal.nome} × ${e.comparado.nome}`,
  ].join(' · ');
}

/** Quem entra em cada média, com os nomes do grupo regional. */
export function descreverGruposReferencia(e: ExploradorGastosModel): string[] {
  const pares = e.regiao.pares.map((p) => p.nome);
  // A BE22 só identifica os pares que entraram em alguma média; os demais contam no total.
  const semDado = e.regiao.totalPares - pares.length;
  if (semDado > 0) pares.push(`${semDado} sem dado no exercício`);
  const regional = e.regiao.totalPares
    ? `${REFERENCIAS_EXPLORADOR.regional}: demais municípios do SIE na região imediata de ${e.regiao.nome} (${listarItens(pares)}), sem ${e.principal.nome}.`
    : `${e.principal.nome} não tem outros municípios do SIE na região imediata de ${e.regiao.nome}: não há média regional.`;
  const sie = `${REFERENCIAS_EXPLORADOR.sie}: os ${e.municipiosSie} municípios do SIE com informação no exercício, inclusive os dois selecionados.`;
  return [regional, sie];
}

/** Avisos de cobertura do exercício, na ordem de exibição. */
export function montarAvisosExplorador(e: ExploradorGastosModel): string[] {
  const avisos: string[] = [];
  for (const lado of ['principal', 'comparado'] as const) {
    const semValor = e.linhas.every((l) => l[lado].valor === null);
    const total = e.linhas.find((l) => l.contaPai === null)?.[lado];
    if (semValor && total && total.disponibilidade !== 'declarado') {
      const motivo =
        motivoAusencia(total.disponibilidade) ?? TEXTOS_EXPLORADOR_GASTOS.semInformacao;
      avisos.push(`${e[lado].nome} não tem informação em ${e.ano} (${minusculaInicial(motivo)}).`);
    }
  }
  if (e.regiao.totalPares === 0) {
    avisos.push(
      `${e.principal.nome} é o único município do SIE na região imediata de ${e.regiao.nome}: a média regional fica indisponível.`,
    );
  }
  if (e.linhas.some((l) => CONTAS_COBERTURA_PARCIAL.has(l.conta))) {
    avisos.push(TEXTOS_EXPLORADOR_GASTOS.coberturaParcial);
  }
  return avisos;
}

export function descreverFonteExplorador(e: ExploradorGastosModel): string {
  const carga = formatarDataCarga(e.fonte.dataCarga);
  return [
    `Fonte: ${e.fonte.nome}, Anexo ${e.fonte.anexo}`,
    `Exercício ${e.ano}`,
    rotuloEstagio(e.estagio),
    e.medida === 'valor'
      ? 'Valores em reais nominais (R$)'
      : 'Participação em % do total da função 12',
    carga ? `Carga de ${carga}` : 'Data da carga não informada',
  ].join(' · ');
}
