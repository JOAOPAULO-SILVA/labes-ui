import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** Uma aba da navegação; cada aba é uma rota. */
export interface AbaAnaliseTemporal {
  rotulo: string;
  rota: string;
  /** Classe do PrimeIcons, ex.: `pi-building`. */
  icone: string;
  /** Ativa só na rota exata (use quando outra aba for sub-rota desta). */
  exata?: boolean;
}

/**
 * Abas da análise temporal de infraestrutura (REQ07 §2.1): "Análise por Escola" (Frente 1)
 * e "Análise por Município" (Frente 2). Cada aba é uma rota; não há seleção mista.
 */
export const ABAS_ANALISE_TEMPORAL_INFRAESTRUTURA: readonly AbaAnaliseTemporal[] = [
  {
    rotulo: 'Análise por Escola',
    rota: '/indicadores/infraestrutura/analise-temporal',
    icone: 'pi-building',
    exata: true,
  },
  {
    rotulo: 'Análise por Município',
    rota: '/indicadores/infraestrutura/analise-temporal/municipio',
    icone: 'pi-map-marker',
  },
];

/** Abas de navegação entre visões; por padrão, as da análise temporal de infraestrutura. */
@Component({
  selector: 'app-abas-analise-temporal',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="abas" [attr.aria-label]="rotuloNavegacao()">
      @for (aba of abas(); track aba.rota) {
        <a
          class="abas__aba"
          [routerLink]="aba.rota"
          routerLinkActive="is-ativa"
          [routerLinkActiveOptions]="{ exact: aba.exata ?? false }"
          [queryParamsHandling]="preservarConsulta() ? 'preserve' : ''"
          ariaCurrentWhenActive="page"
        >
          <i [class]="'pi ' + aba.icone" aria-hidden="true"></i>
          {{ aba.rotulo }}
        </a>
      }
    </nav>
  `,
  styles: `
    :host {
      display: block;
    }
    .abas {
      display: grid;
      grid-auto-columns: minmax(0, 1fr);
      grid-auto-flow: column;
      gap: 8px;
      padding: 6px;
      border: 1px solid #dce5ef;
      border-radius: 10px;
      background: #fff;
    }
    .abas__aba {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 12px 16px;
      border-bottom: 3px solid #dce5ef;
      border-radius: 6px 6px 0 0;
      color: var(--sie-color-muted);
      font-size: 0.92rem;
      font-weight: 800;
      text-align: center;
      text-decoration: none;
    }
    .abas__aba:hover {
      color: var(--sie-color-primary);
    }
    .abas__aba:focus-visible {
      outline: 2px solid var(--sie-color-primary);
      outline-offset: -2px;
    }
    .abas__aba.is-ativa {
      border-bottom-color: var(--sie-color-primary);
      background: #eef4ff;
      color: var(--sie-color-primary);
    }
    @media (max-width: 480px) {
      .abas__aba {
        padding: 10px 6px;
        font-size: 0.82rem;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AbasAnaliseTemporalComponent {
  readonly abas = input<readonly AbaAnaliseTemporal[]>(ABAS_ANALISE_TEMPORAL_INFRAESTRUTURA);
  readonly rotuloNavegacao = input('Visões da análise temporal');
  /** Mantém a consulta da URL (ex.: `?municipio=`) ao trocar de aba, como em Gastos com Educação. */
  readonly preservarConsulta = input(false);
}
