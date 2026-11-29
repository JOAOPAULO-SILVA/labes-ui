import {
  EstadoTaxaDistorcao,
  MotivoVariacaoIndisponivel,
  PontoDistorcaoModel,
  TaxaDistorcaoModel,
  VariacaoDistorcaoModel,
} from '../models/distorcao-idade-serie.models';

/** Casas decimais das taxas do INEP enquanto a API não informar a precisão oficial. */
export const PRECISAO_PADRAO_DISTORCAO = 1;

/** Como cada ausência aparece na tela; nenhuma delas é "0%". */
export const ROTULOS_ESTADO_TAXA: Readonly<
  Record<Exclude<EstadoTaxaDistorcao, 'disponivel'>, string>
> = {
  nao_informado: 'Não informado pelo INEP',
  sem_registro: 'Sem registro neste recorte',
};

const formatos = new Map<number, Intl.NumberFormat>();

function formato(casas: number): Intl.NumberFormat {
  let f = formatos.get(casas);
  if (!f) {
    f = new Intl.NumberFormat('pt-BR', {
      minimumFractionDigits: casas,
      maximumFractionDigits: casas,
    });
    formatos.set(casas, f);
  }
  return f;
}

/** "23,7%", sempre com a precisão oficial (0 vira "0,0%"). */
export function formatarTaxa(valor: number, casas = PRECISAO_PADRAO_DISTORCAO): string {
  return `${formato(casas).format(valor)}%`;
}

export function taxaDisponivel(taxa: TaxaDistorcaoModel): taxa is TaxaDistorcaoModel & {
  valor: number;
} {
  return taxa.estado === 'disponivel' && taxa.valor !== null;
}

/** A taxa formatada ou o rótulo da ausência ("Não informado pelo INEP"). */
export function formatarTaxaOuEstado(
  taxa: TaxaDistorcaoModel,
  casas = PRECISAO_PADRAO_DISTORCAO,
): string {
  if (taxaDisponivel(taxa)) return formatarTaxa(taxa.valor, casas);
  return ROTULOS_ESTADO_TAXA[taxa.estado === 'sem_registro' ? 'sem_registro' : 'nao_informado'];
}

/** "+2,3 p.p.", "−4,3 p.p." (sinal de menos tipográfico) ou "0,0 p.p.". */
export function formatarPontosPercentuais(
  valor: number,
  casas = PRECISAO_PADRAO_DISTORCAO,
): string {
  const sinal = valor > 0 ? '+' : valor < 0 ? '−' : '';
  return `${sinal}${formato(casas).format(Math.abs(valor))} p.p.`;
}

/**
 * `a − b` em pontos percentuais. A conta é feita em unidades da última casa decimal para
 * não carregar erro de ponto flutuante: 29,8 − 34,1 dá −4,3, não −4,300000000000001.
 */
export function diferencaEmPontos(a: number, b: number, casas = PRECISAO_PADRAO_DISTORCAO): number {
  const fator = 10 ** casas;
  const resultado = (Math.round(a * fator) - Math.round(b * fator)) / fator;
  return resultado === 0 ? 0 : resultado;
}

export type TendenciaVariacao = 'aumento' | 'reducao' | 'estavel';

export function tendenciaDaVariacao(pontosPercentuais: number): TendenciaVariacao {
  if (pontosPercentuais > 0) return 'aumento';
  if (pontosPercentuais < 0) return 'reducao';
  return 'estavel';
}

function taxaNoAno(pontos: readonly PontoDistorcaoModel[], ano: number): TaxaDistorcaoModel {
  const ponto = pontos.find((p) => p.ano === ano);
  return ponto
    ? { valor: ponto.valor, estado: ponto.estado }
    : { valor: null, estado: 'sem_registro' };
}

/**
 * Variação entre os extremos do intervalo (não o ano mais próximo com dado). Sem taxa em
 * algum extremo, não há variação e o motivo diz qual faltou. `informado` é o valor que a
 * API já calculou; sem ele, a diferença é feita aqui.
 */
export function montarVariacao(
  pontos: readonly PontoDistorcaoModel[],
  anoInicial: number,
  anoFinal: number,
  informado: number | null = null,
  casas = PRECISAO_PADRAO_DISTORCAO,
): VariacaoDistorcaoModel {
  const taxaInicial = taxaNoAno(pontos, anoInicial);
  const taxaFinal = taxaNoAno(pontos, anoFinal);
  const base = { anoInicial, anoFinal, taxaInicial, taxaFinal };

  if (taxaDisponivel(taxaInicial) && taxaDisponivel(taxaFinal)) {
    return {
      ...base,
      pontosPercentuais: informado ?? diferencaEmPontos(taxaFinal.valor, taxaInicial.valor, casas),
      motivo: null,
    };
  }

  let motivo: MotivoVariacaoIndisponivel = 'ambas_indisponiveis';
  if (taxaDisponivel(taxaInicial)) motivo = 'taxa_final_indisponivel';
  else if (taxaDisponivel(taxaFinal)) motivo = 'taxa_inicial_indisponivel';
  return { ...base, pontosPercentuais: null, motivo };
}

function ausenciaNoAno(ano: number, taxa: TaxaDistorcaoModel): string {
  const texto = formatarTaxaOuEstado(taxa);
  return `${ano}: ${texto.charAt(0).toLowerCase()}${texto.slice(1)}`;
}

/**
 * Texto da variação, sem atribuir causa: "Redução de 4,3 p.p. desde 2022",
 * "Aumento de 1,2 p.p. desde 2022", "Sem variação desde 2022" ou o motivo da ausência.
 */
export function descreverVariacao(
  variacao: VariacaoDistorcaoModel,
  casas = PRECISAO_PADRAO_DISTORCAO,
): string {
  const pp = variacao.pontosPercentuais;
  if (pp === null) {
    const { anoInicial, anoFinal, taxaInicial, taxaFinal } = variacao;
    const faltas =
      variacao.motivo === 'taxa_inicial_indisponivel'
        ? [ausenciaNoAno(anoInicial, taxaInicial)]
        : variacao.motivo === 'taxa_final_indisponivel'
          ? [ausenciaNoAno(anoFinal, taxaFinal)]
          : [ausenciaNoAno(anoInicial, taxaInicial), ausenciaNoAno(anoFinal, taxaFinal)];
    return `Variação indisponível (${faltas.join('; ')})`;
  }
  const modulo = `${formato(casas).format(Math.abs(pp))} p.p.`;
  if (pp > 0) return `Aumento de ${modulo} desde ${variacao.anoInicial}`;
  if (pp < 0) return `Redução de ${modulo} desde ${variacao.anoInicial}`;
  return `Sem variação desde ${variacao.anoInicial}`;
}
