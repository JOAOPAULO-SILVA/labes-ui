import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router, provideRouter } from '@angular/router';
import { filter, firstValueFrom } from 'rxjs';
import { describe, expect, it } from 'vitest';

import { CATALOGO_INDICADORES } from '../../../../core/navigation/catalogo-indicadores';
import { IndicadoresCardsComponent } from '../../../indicadores/components/indicadores-cards/indicadores-cards.component';
import { indicadoresRoutes } from '../../../indicadores/indicadores.routes';
import { InicioIndicadoresComponent } from './inicio-indicadores.component';

const renderizar = <T>(componente: Type<T>): HTMLElement => {
  const fixture = TestBed.createComponent(componente);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
};

const cartoes = (el: HTMLElement, seletor: string) =>
  [...el.querySelectorAll<HTMLAnchorElement>(seletor)].map((a) => ({
    titulo: a.querySelector('h3')?.textContent?.trim(),
    href: a.getAttribute('href'),
  }));

describe('InicioIndicadoresComponent (FE31)', () => {
  const configurar = (rotas = provideRouter([])) =>
    TestBed.configureTestingModule({
      imports: [InicioIndicadoresComponent, IndicadoresCardsComponent],
      providers: [rotas],
    });

  it('mostra os cinco indicadores, cada um uma única vez, com Gastos com Educação por último', () => {
    configurar();
    const titulos = cartoes(renderizar(InicioIndicadoresComponent), 'a.indicator-card').map(
      (c) => c.titulo,
    );
    expect(titulos).toEqual([
      'Acessibilidade',
      'Conectividade',
      'Infraestrutura',
      'Distorção Idade-Série',
      'Gastos com Educação',
    ]);
    expect(new Set(titulos).size).toBe(titulos.length);
  });

  it('usa o mesmo catálogo e os mesmos destinos da aba Indicadores', () => {
    configurar();
    const inicio = cartoes(renderizar(InicioIndicadoresComponent), 'a.indicator-card');
    const indicadores = cartoes(renderizar(IndicadoresCardsComponent), 'a.indicadores-card');
    expect(inicio).toEqual(indicadores);
    expect(inicio.map((c) => c.href)).toEqual(CATALOGO_INDICADORES.map((i) => i.route));
  });

  it('o cartão de Gastos é um link com nome acessível, o texto do card e foco pelo teclado', () => {
    configurar();
    const el = renderizar(InicioIndicadoresComponent);
    const card = el.querySelector<HTMLAnchorElement>(
      'a[aria-label="Abrir indicador de Gastos com Educação"]',
    );
    expect(card?.getAttribute('href')).toBe('/indicadores/gastos-educacao');
    expect(card?.textContent).toContain(
      'Consulte os investimentos municipais em Educação, acompanhe a evolução das despesas e compare a distribuição dos recursos entre diferentes etapas de ensino.',
    );
    // Link nativo: entra na ordem de foco do teclado e é ativado com Enter.
    expect(card?.tabIndex).toBe(0);
    expect(card?.hasAttribute('tabindex')).toBe(false);
  });

  it('ativar o cartão abre a mesma consulta de Gastos da página Indicadores', async () => {
    configurar(provideRouter([{ path: 'indicadores', children: indicadoresRoutes }]));
    const el = renderizar(InicioIndicadoresComponent);
    const router = TestBed.inject(Router);

    const navegou = firstValueFrom(router.events.pipe(filter((e) => e instanceof NavigationEnd)));
    el.querySelector<HTMLAnchorElement>(
      'a[aria-label="Abrir indicador de Gastos com Educação"]',
    )!.click();
    await navegou;

    expect(router.url).toBe('/indicadores/gastos-educacao/consulta-anual');
  }, 20_000);
});
