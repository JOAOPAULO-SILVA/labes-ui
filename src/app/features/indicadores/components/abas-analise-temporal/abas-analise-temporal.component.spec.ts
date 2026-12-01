import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

import { AbasAnaliseTemporalComponent } from './abas-analise-temporal.component';

describe('AbasAnaliseTemporalComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AbasAnaliseTemporalComponent],
      providers: [provideRouter([])],
    });
  });

  const links = (el: HTMLElement) =>
    [...el.querySelectorAll('a')].map((a) => [a.textContent?.trim(), a.getAttribute('href')]);

  it('mantém as abas da infraestrutura por padrão', () => {
    const fixture = TestBed.createComponent(AbasAnaliseTemporalComponent);
    fixture.detectChanges();
    expect(links(fixture.nativeElement)).toEqual([
      ['Análise por Escola', '/indicadores/infraestrutura/analise-temporal'],
      ['Análise por Município', '/indicadores/infraestrutura/analise-temporal/municipio'],
    ]);
  });

  it('aceita outras abas e outro rótulo de navegação', () => {
    const fixture = TestBed.createComponent(AbasAnaliseTemporalComponent);
    fixture.componentRef.setInput('abas', [
      { rotulo: 'Análise temporal', rota: '/a', icone: 'pi-chart-line' },
      { rotulo: 'Análise comparativa', rota: '/b', icone: 'pi-clone' },
    ]);
    fixture.componentRef.setInput('rotuloNavegacao', 'Visões da distorção idade-série');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(links(el)).toEqual([
      ['Análise temporal', '/a'],
      ['Análise comparativa', '/b'],
    ]);
    expect(el.querySelector('nav')?.getAttribute('aria-label')).toBe(
      'Visões da distorção idade-série',
    );
  });
});
