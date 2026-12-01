import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { ComparacaoResumoComponent } from './comparacao-resumo.component';

describe('ComparacaoResumoComponent (tendência da variação)', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [ComparacaoResumoComponent] });
  });

  it('põe seta e cor na descrição só quando o item tem tendência', () => {
    const fixture = TestBed.createComponent(ComparacaoResumoComponent);
    fixture.componentRef.setInput('itensProntos', [
      {
        titulo: 'Anos finais (EF)',
        valor: '29,8%',
        descricao: 'Redução de 4,3 p.p. desde 2022',
        icone: 'pi-chart-line',
        tendencia: 'reducao',
      },
      { titulo: 'Escolas', valor: '12', descricao: 'Rede de Belém', icone: 'pi-building' },
    ]);
    fixture.detectChanges();

    const descricoes = [...(fixture.nativeElement as HTMLElement).querySelectorAll('small')];
    expect(descricoes[0].classList).toContain('tendencia--reducao');
    expect(descricoes[0].querySelector('.pi-arrow-down')).not.toBeNull();
    expect(descricoes[0].textContent?.trim()).toBe('Redução de 4,3 p.p. desde 2022');
    expect(descricoes[1].className).toBe('');
    expect(descricoes[1].querySelector('.pi')).toBeNull();
  });
});
