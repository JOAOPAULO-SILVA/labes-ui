import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { indicadoresRoutes } from '../../indicadores.routes';
import { IndicadoresCardsComponent } from './indicadores-cards.component';

describe('IndicadoresCardsComponent (FE17)', () => {
  const criar = () => {
    TestBed.configureTestingModule({
      imports: [IndicadoresCardsComponent],
      providers: [provideRouter([])],
    });
    const fixture = TestBed.createComponent(IndicadoresCardsComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('mostra o quarto card, "Distorção Idade-Série", ao lado dos outros três', () => {
    const el = criar();
    const titulos = [...el.querySelectorAll('.indicadores-card h3')].map((h) =>
      h.textContent?.trim(),
    );
    expect(titulos).toEqual([
      'Acessibilidade',
      'Conectividade',
      'Infraestrutura',
      'Distorção Idade-Série',
      'Gastos com Educação',
    ]);
    expect(el.querySelector('.indicadores-grid--quatro')).not.toBeNull();
  });

  it('FE22: o card "Gastos com Educação" leva à consulta anual', async () => {
    const el = criar();
    const card = el.querySelector<HTMLAnchorElement>(
      'a[aria-label="Abrir indicador de Gastos com Educação"]',
    );
    expect(card?.getAttribute('href')).toBe('/indicadores/gastos-educacao');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'indicadores', children: indicadoresRoutes }])],
    });
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/indicadores/gastos-educacao');
    expect(router.url).toBe('/indicadores/gastos-educacao/consulta-anual');
  }, 20_000);

  it('o card é um link acessível por teclado para a área da distorção', () => {
    const el = criar();
    const card = el.querySelector<HTMLAnchorElement>(
      'a[aria-label="Abrir indicador de Distorção Idade-Série"]',
    );
    expect(card?.getAttribute('href')).toBe('/indicadores/distorcao-idade-serie');
    expect(card?.textContent).toContain(
      'Acompanhe o percentual de estudantes com atraso escolar de dois anos ou mais por etapa, série e rede de ensino (2022-2025).',
    );
  });

  // Carrega as rotas sob demanda; na suíte completa passa dos 5 s padrão em máquinas mais lentas.
  it('a rota da área abre a aba "Visão geral"', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'indicadores', children: indicadoresRoutes }])],
    });
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/indicadores/distorcao-idade-serie');
    expect(router.url).toBe('/indicadores/distorcao-idade-serie/visao-geral');
  }, 20_000);
});
