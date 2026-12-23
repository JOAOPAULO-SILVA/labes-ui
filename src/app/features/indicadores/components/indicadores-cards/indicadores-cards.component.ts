import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ArrowRight, LucideAngularModule } from 'lucide-angular';

import {
  CATALOGO_INDICADORES,
  IndicadorCatalogoItem,
} from '../../../../core/navigation/catalogo-indicadores';

/** Mantido para quem já tipava os itens pelo nome antigo. */
export type IndicadoresCardItem = IndicadorCatalogoItem;

@Component({
  selector: 'app-indicadores-cards',
  standalone: true,
  imports: [LucideAngularModule, NgTemplateOutlet, RouterLink],
  templateUrl: './indicadores-cards.component.html',
  styleUrl: './indicadores-cards.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IndicadoresCardsComponent {
  readonly arrowRightIcon = ArrowRight;

  readonly heading = input('Selecione um indicador para visualizar');
  readonly items = input<readonly IndicadoresCardItem[]>(CATALOGO_INDICADORES);
}
