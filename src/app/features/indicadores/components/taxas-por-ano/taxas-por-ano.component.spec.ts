import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { TaxasPorAnoComponent } from './taxas-por-ano.component';

describe('TaxasPorAnoComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [TaxasPorAnoComponent] });
  });

  it('lista as taxas de cada ano e marca as ausências', () => {
    const fixture = TestBed.createComponent(TaxasPorAnoComponent);
    fixture.componentRef.setInput('cartoes', [
      {
        ano: 2023,
        variante: 'com_dados',
        linhas: [
          { rotulo: 'Anos iniciais (EF)', valor: '0,0%', cor: '#0072b2', disponivel: true },
          {
            rotulo: 'Anos finais (EF)',
            valor: 'Não informado pelo INEP',
            cor: '#d55e00',
            disponivel: false,
          },
        ],
      },
      { ano: 2024, variante: 'inicial', linhas: [], mensagem: 'Selecione um município' },
    ]);
    fixture.componentRef.setInput('comoInterpretar', 'Não informado não equivale a zero.');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const linhas = [...el.querySelectorAll('.taxa-ano')];
    expect(linhas.map((l) => l.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Anos iniciais (EF): 0,0%',
      'Anos finais (EF): Não informado pelo INEP',
    ]);
    expect(linhas[1].classList).toContain('taxa-ano--ausente');
    expect(el.textContent).toContain('Selecione um município');
    expect(el.querySelector('.como-interpretar')?.textContent).toContain(
      'Não informado não equivale a zero.',
    );
  });

  it('mostra esqueletos e esconde "Como interpretar" durante o carregamento', () => {
    const fixture = TestBed.createComponent(TaxasPorAnoComponent);
    fixture.componentRef.setInput('cartoes', [{ ano: 2022, variante: 'inicial', linhas: [] }]);
    fixture.componentRef.setInput('comoInterpretar', 'Texto');
    fixture.componentRef.setInput('carregando', true);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.skeleton-valor')).not.toBeNull();
    expect(el.querySelector('.como-interpretar')).toBeNull();
  });
});
