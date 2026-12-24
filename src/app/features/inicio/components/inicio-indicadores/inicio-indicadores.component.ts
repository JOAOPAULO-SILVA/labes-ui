import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ArrowRight, LucideAngularModule } from 'lucide-angular';

import { CATALOGO_INDICADORES } from '../../../../core/navigation/catalogo-indicadores';
import { AppButtonComponent } from '../../../../shared/ui';

@Component({
  selector: 'app-inicio-indicadores',
  standalone: true,
  imports: [AppButtonComponent, LucideAngularModule, NgTemplateOutlet, RouterLink],
  templateUrl: './inicio-indicadores.component.html',
  styleUrl: './inicio-indicadores.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InicioIndicadoresComponent {
  readonly arrowRightIcon = ArrowRight;

  /** FE31 (#126): os mesmos cartões e destinos da aba Indicadores, sem cópia local. */
  readonly indicadores = CATALOGO_INDICADORES;
}
