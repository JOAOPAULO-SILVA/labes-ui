/**
 * Funções de tela da consulta anual de gastos com Educação (FE22). São puras e trabalham
 * com os models (nunca com a resposta da API).
 */
import { ItemResumoComparacaoModel } from '../../../mappers/comparacao-grafico.mapper';
import {
  ConsultaAnualGastosModel,
  SubfuncaoGastoModel,
  ValorGastoModel,
} from '../../../models/gastos-educacao.models';

export const TEXTOS_CONSULTA_ANUAL_GASTOS = {
  titulo: 'Gastos com Educação',
  subtitulo:
    'Consulte a despesa municipal em Educação de um exercício e sua distribuição entre Ensino Fundamental, Médio e Superior.',
  filtros: {
    municipio: 'Município',
    municipioPlaceholder: 'Selecione um município',
    exercicio: 'Exercício',
    exercicioPlaceholder: 'Selecione o município primeiro',
    exercicioVazio: 'Nenhum exercício disponível',
    semExercicios: 'Não há exercícios carregados para este município.',
    erroExercicios: 'Não foi possível carregar os exercícios. Selecione o município novamente.',
  },
  inicial: 'Selecione um município e um exercício e clique em "Aplicar" para ver os gastos.',
  carregando: 'Carregando os gastos do município…',
  semDados:
    'Não há informação de gastos com Educação para este município e exercício na DCA carregada.',
  tituloTabela: 'Gastos por subfunção',
  /** FE23: abre a série temporal do mesmo município. */
  verEvolucao: 'Ver evolução anual do município',
  semInformacao: 'Sem informação',
  participacaoIndisponivel: 'Indisponível',
  comoInterpretar:
    'A participação é o valor da subfunção dividido pelo total oficial da função Educação (12) no mesmo município, exercício, estágio e recorte contábil. O total inclui outras subfunções (como Educação Infantil e Administração Geral), por isso as participações exibidas podem somar menos de 100%. "Sem informação" indica conta não declarada e não equivale a R$ 0,00.',
} as const;

const ROTULOS_ESTAGIO: Readonly<Record<string, string>> = {
  empenhada: 'Despesas empenhadas',
  liquidada: 'Despesas liquidadas',
  paga: 'Despesas pagas',
};

export const rotuloEstagio = (estagio: string): string =>
  ROTULOS_ESTAGIO[estagio] ?? `Despesas (estágio: ${estagio})`;

const MOEDA = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const PERCENTUAL = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Zero declarado vira "R$ 0,00"; ausência vira "Sem informação". */
export function formatarMoeda(valor: number | null): string {
  // ` ` do Intl atrapalha leitores de tela e testes; o espaço comum basta.
  return valor === null
    ? TEXTOS_CONSULTA_ANUAL_GASTOS.semInformacao
    : MOEDA.format(valor).replace(/\s/g, ' ');
}

export function formatarPercentual(valor: number): string {
  return `${PERCENTUAL.format(valor)}%`;
}

/** `2026-12-07` → `07/12/2026`; texto em outro formato é mostrado como veio. */
export function formatarDataCarga(data: string | null): string | null {
  if (!data) return null;
  const partes = /^(\d{4})-(\d{2})-(\d{2})/.exec(data);
  return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : data;
}

/** Total positivo é o único denominador válido para a participação. */
export const totalPositivo = (total: ValorGastoModel): boolean =>
  total.valor !== null && total.valor > 0;

/** Sem nenhuma das quatro contas: recorte vazio. */
export const semDados = (consulta: ConsultaAnualGastosModel): boolean =>
  consulta.total.valor === null && consulta.subfuncoes.every((s) => s.valor === null);

export interface ParticipacaoExibida {
  valor: string;
  /** Motivo da indisponibilidade, exibido abaixo do valor. */
  detalhe: string | null;
}

export function exibirParticipacao(
  subfuncao: SubfuncaoGastoModel,
  total: ValorGastoModel,
): ParticipacaoExibida {
  const t = TEXTOS_CONSULTA_ANUAL_GASTOS;
  if (subfuncao.valor === null) {
    return { valor: t.participacaoIndisponivel, detalhe: 'Subfunção sem informação' };
  }
  if (!totalPositivo(total)) {
    return {
      valor: t.participacaoIndisponivel,
      detalhe:
        total.valor === null
          ? 'Total da Educação sem informação'
          : 'Total da Educação igual a zero',
    };
  }
  if (subfuncao.participacao === null) {
    return { valor: t.participacaoIndisponivel, detalhe: 'Não calculada pela fonte' };
  }
  return { valor: formatarPercentual(subfuncao.participacao), detalhe: null };
}

export interface LinhaGastoModel {
  conta: string;
  classificacao: string;
  valor: string;
  semValor: boolean;
  participacao: ParticipacaoExibida;
}

/** As três subfunções, na ordem da API (Fundamental, Médio, Superior). */
export function montarLinhasGastos(consulta: ConsultaAnualGastosModel): LinhaGastoModel[] {
  return consulta.subfuncoes.map((s) => ({
    conta: s.conta,
    classificacao: s.classificacao,
    valor: formatarMoeda(s.valor),
    semValor: s.valor === null,
    participacao: exibirParticipacao(s, consulta.total),
  }));
}

export function montarCartoesGastos(
  consulta: ConsultaAnualGastosModel,
): ItemResumoComparacaoModel[] {
  const carga = formatarDataCarga(consulta.fonte.dataCarga);
  return [
    {
      titulo: 'Total da Educação',
      valor: formatarMoeda(consulta.total.valor),
      descricao: `Função 12 · ${consulta.municipio.nome}`,
      icone: 'pi-wallet',
    },
    {
      titulo: 'Exercício',
      valor: String(consulta.ano),
      descricao: `${rotuloEstagio(consulta.estagio)} · Reais nominais (R$)`,
      icone: 'pi-calendar',
    },
    {
      titulo: 'Fonte',
      valor: consulta.fonte.nome,
      descricao: `Anexo ${consulta.fonte.anexo} · ${carga ? `carga de ${carga}` : 'data da carga não informada'}`,
      icone: 'pi-database',
    },
  ];
}

/** Cartões sem valores: estado inicial, carregamento ou erro. */
export function montarCartoesGastosVazios(
  ano: number | null,
  descricao?: string,
): ItemResumoComparacaoModel[] {
  return [
    { titulo: 'Total da Educação', valor: '—', descricao, icone: 'pi-wallet' },
    { titulo: 'Exercício', valor: ano === null ? '—' : String(ano), icone: 'pi-calendar' },
    { titulo: 'Fonte', valor: 'DCA/Siconfi', descricao: 'Anexo I-E', icone: 'pi-database' },
  ];
}

export function descreverFonteGastos(consulta: ConsultaAnualGastosModel): string {
  const carga = formatarDataCarga(consulta.fonte.dataCarga);
  return [
    `Fonte: ${consulta.fonte.nome}, Anexo ${consulta.fonte.anexo}`,
    `Exercício ${consulta.ano}`,
    rotuloEstagio(consulta.estagio),
    'Valores em reais nominais (R$)',
    carga ? `Carga de ${carga}` : 'Data da carga não informada',
  ].join(' · ');
}
