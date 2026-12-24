import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { AcessibilidadeFacade } from '../../../facades/acessibilidade.facade';
import { AbasAnaliseTemporalComponent } from '../../../components/abas-analise-temporal/abas-analise-temporal.component';
import { PaginaCabecalhoComponent } from '../../../components/pagina-cabecalho/pagina-cabecalho.component';
import { AnaliseTemporalPanoramaComponent } from '../../../components/analise-temporal-panorama/analise-temporal-panorama.component';
import { AREA_ACESSIBILIDADE } from '../../../utils/area-analise-temporal';

/** Aba "Panorama do Pará": evolução das métricas no estado e por rede (dados da API). */
@Component({
  selector: 'app-analise-temporal-page',
  standalone: true,
  imports: [
    AbasAnaliseTemporalComponent,
    PaginaCabecalhoComponent,
    AnaliseTemporalPanoramaComponent,
  ],
  templateUrl: './analise-temporal-page.component.html',
  styleUrl: './analise-temporal-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnaliseTemporalPageComponent {
  protected readonly abas = AREA_ACESSIBILIDADE.abas;
  protected readonly facade = inject(AcessibilidadeFacade);
}
