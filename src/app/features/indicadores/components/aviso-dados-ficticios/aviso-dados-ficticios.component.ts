import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Faixa exibida enquanto a tela usa dados simulados (sem API). Garante que valores
 * fictícios nunca sejam lidos como informação oficial (FE17/FE18/FE19/FE20).
 */
@Component({
  selector: 'app-aviso-dados-ficticios',
  standalone: true,
  template: `
    <aside class="aviso-ficticio" role="note">
      <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
      <p>
        <strong>Prévia com dados fictícios.</strong>
        {{ texto() }}
      </p>
    </aside>
  `,
  styles: `
    :host {
      display: block;
    }
    .aviso-ficticio {
      display: flex;
      gap: 10px;
      align-items: flex-start;
      padding: 12px 16px;
      border: 1px solid #f0c36d;
      border-radius: 8px;
      background: #fff8e6;
      color: #6b4a00;
      font-size: 0.85rem;
      line-height: 1.45;
    }
    .aviso-ficticio p {
      margin: 0;
    }
    .aviso-ficticio .pi {
      margin-top: 2px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AvisoDadosFicticiosComponent {
  readonly texto = input(
    'Os valores desta tela são simulados no formato da proposta de contrato (BE16/BE17) e não são taxas oficiais do INEP. Eles serão trocados pelos dados reais quando a API estiver disponível.',
  );
}
