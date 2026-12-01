import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Uma taxa dentro do cartão do ano: um indicador (FE19) ou um item comparado (FE20). */
export interface LinhaTaxaAnoModel {
  rotulo: string;
  /** Taxa formatada ou o rótulo da ausência ("Não informado pelo INEP"). */
  valor: string;
  /** Cor da linha correspondente no gráfico. */
  cor: string;
  disponivel: boolean;
  /** Texto complementar, ex.: a diferença em p.p. na análise comparativa. */
  detalhe?: string;
}

export type VarianteCartaoTaxasAno = 'com_dados' | 'sem_dados' | 'inicial';

export interface CartaoTaxasAnoModel {
  ano: number;
  linhas: LinhaTaxaAnoModel[];
  variante: VarianteCartaoTaxasAno;
  /** Mensagem no lugar das linhas (estado inicial). */
  mensagem?: string;
}

/**
 * Cartões por ano (mesmo visual de "Escolas elegíveis e cobertura por ano" da REQ07):
 * cada ano lista as taxas com a cor da linha do gráfico. É também a leitura em texto do
 * gráfico, então 0,0%, "não informado" e "sem registro" aparecem escritos.
 */
@Component({
  selector: 'app-taxas-por-ano',
  standalone: true,
  templateUrl: './taxas-por-ano.component.html',
  styleUrls: ['../cobertura-anos/cobertura-anos.component.scss', './taxas-por-ano.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaxasPorAnoComponent {
  readonly titulo = input('Taxas por ano');
  readonly cartoes = input<readonly CartaoTaxasAnoModel[]>([]);
  readonly carregando = input(false);
  /** Texto de "Como interpretar" abaixo dos cartões; `null` esconde o bloco. */
  readonly comoInterpretar = input<string | null>(null);
}
