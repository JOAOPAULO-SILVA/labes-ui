import { Type } from '@angular/core';
import { Routes } from '@angular/router';

import {
  AreaComApiPropria,
  FonteFiltrosArea,
  provideAnaliseTemporalDaArea,
} from './facades/analise-temporal-area.facade';
import { AcessibilidadeFacade } from './facades/acessibilidade.facade';
import { AREA_ACESSIBILIDADE, ConfigAreaAnaliseTemporal } from './utils/area-analise-temporal';

/**
 * Análise temporal de acessibilidade (FE27, FE28): as mesmas telas da infraestrutura (análise
 * por escola, por município e comparação múltipla), com a área e a fonte dos dados fornecidas
 * pela rota (BE23 na escola; simulada no município), e o panorama do Pará como terceira aba.
 */
function rotasAnaliseTemporalDaArea(
  config: ConfigAreaAnaliseTemporal & { area: AreaComApiPropria },
  filtros: Type<FonteFiltrosArea>,
  panorama: () => Promise<Type<unknown>>,
): Routes {
  const providers = provideAnaliseTemporalDaArea(config, filtros);
  return [
    {
      path: `${config.area}/analise-temporal`,
      providers,
      loadComponent: () =>
        import('./pages/infraestrutura/analise-temporal-page/analise-temporal-page.component').then(
          (m) => m.AnaliseTemporalPageComponent,
        ),
    },
    {
      path: `${config.area}/analise-temporal/municipio`,
      providers,
      loadComponent: () =>
        import('./pages/infraestrutura/visao-municipio-page/visao-municipio-page.component').then(
          (m) => m.VisaoMunicipioPageComponent,
        ),
    },
    { path: `${config.area}/analise-temporal/panorama`, loadComponent: panorama },
    {
      // Como na infraestrutura (FE11): protótipo com dados fictícios, fora do menu.
      path: `${config.area}/comparacao-multipla`,
      providers,
      loadComponent: () =>
        import('./pages/infraestrutura/comparacao-multipla-page/comparacao-multipla-page.component').then(
          (m) => m.ComparacaoMultiplaPageComponent,
        ),
    },
  ];
}

export const indicadoresRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/indicadores-home-page/indicadores-home-page.component').then(
        (m) => m.IndicadoresHomePageComponent,
      ),
  },
  {
    path: 'acessibilidade',
    loadComponent: () =>
      import('./pages/acessibilidade-page/acessibilidade-page.component').then(
        (m) => m.AcessibilidadePageComponent,
      ),
  },
  {
    path: 'acessibilidade/visao-geral',
    loadComponent: () =>
      import('./pages/acessibilidade/visao-geral-page/visao-geral-page.component').then(
        (m) => m.VisaoGeralPageComponent,
      ),
  },
  ...rotasAnaliseTemporalDaArea(AREA_ACESSIBILIDADE, AcessibilidadeFacade, () =>
    import('./pages/acessibilidade/analise-temporal-page/analise-temporal-page.component').then(
      (m) => m.AnaliseTemporalPageComponent,
    ),
  ),
  {
    path: 'acessibilidade/escolas',
    loadComponent: () =>
      import('./pages/acessibilidade/escolas-page/escolas-page.component').then(
        (m) => m.EscolasPageComponent,
      ),
  },
  {
    path: 'acessibilidade/escolas/:id',
    loadComponent: () =>
      import('./pages/acessibilidade/escola-detalhe-page/escola-detalhe-page.component').then(
        (m) => m.EscolaDetalhePageComponent,
      ),
  },
  {
    path: 'conectividade',
    loadComponent: () =>
      import('./pages/conectividade-page/conectividade-page.component').then(
        (m) => m.ConectividadePageComponent,
      ),
  },
  {
    path: 'conectividade/visao-geral',
    loadComponent: () =>
      import('./pages/conectividade/visao-geral-page/visao-geral-page.component').then(
        (m) => m.VisaoGeralPageComponent,
      ),
  },
  // FE29 e FE30: telas próprias, porque a BE24 agrega cada métrica pelo tipo (sem índice).
  {
    path: 'conectividade/analise-temporal',
    loadComponent: () =>
      import('./pages/conectividade/analise-temporal-escola-page/conectividade-escola-page.component').then(
        (m) => m.ConectividadeEscolaPageComponent,
      ),
  },
  {
    path: 'conectividade/analise-temporal/municipio',
    loadComponent: () =>
      import('./pages/conectividade/analise-temporal-municipio-page/conectividade-municipio-page.component').then(
        (m) => m.ConectividadeMunicipioPageComponent,
      ),
  },
  {
    path: 'conectividade/analise-temporal/panorama',
    loadComponent: () =>
      import('./pages/conectividade/analise-temporal-page/analise-temporal-page.component').then(
        (m) => m.AnaliseTemporalPageComponent,
      ),
  },
  {
    path: 'conectividade/escolas',
    loadComponent: () =>
      import('./pages/conectividade/escolas-page/escolas-page.component').then(
        (m) => m.EscolasPageComponent,
      ),
  },
  {
    path: 'conectividade/escolas/:id',
    loadComponent: () =>
      import('./pages/conectividade/escola-detalhe-page/escola-detalhe-page.component').then(
        (m) => m.EscolaDetalhePageComponent,
      ),
  },
  {
    path: 'infraestrutura',
    loadComponent: () =>
      import('./pages/infraestrutura-page/infraestrutura-page.component').then(
        (m) => m.InfraestruturaPageComponent,
      ),
  },
  {
    path: 'infraestrutura/visao-geral',
    loadComponent: () =>
      import('./pages/infraestrutura/visao-geral-page/visao-geral-page.component').then(
        (m) => m.VisaoGeralPageComponent,
      ),
  },
  {
    path: 'infraestrutura/analise-temporal',
    loadComponent: () =>
      import('./pages/infraestrutura/analise-temporal-page/analise-temporal-page.component').then(
        (m) => m.AnaliseTemporalPageComponent,
      ),
  },
  {
    path: 'infraestrutura/analise-temporal/municipio',
    loadComponent: () =>
      import('./pages/infraestrutura/visao-municipio-page/visao-municipio-page.component').then(
        (m) => m.VisaoMunicipioPageComponent,
      ),
  },
  {
    // FE11: protótipo de descoberta com dados fictícios; propositalmente fora do menu.
    path: 'infraestrutura/comparacao-multipla',
    loadComponent: () =>
      import('./pages/infraestrutura/comparacao-multipla-page/comparacao-multipla-page.component').then(
        (m) => m.ComparacaoMultiplaPageComponent,
      ),
  },
  {
    path: 'infraestrutura/escolas',
    loadComponent: () =>
      import('./pages/infraestrutura/escolas-page/escolas-page.component').then(
        (m) => m.EscolasPageComponent,
      ),
  },
  {
    path: 'infraestrutura/escolas/:id',
    loadComponent: () =>
      import('./pages/infraestrutura/escola-detalhe-page/escola-detalhe-page.component').then(
        (m) => m.EscolaDetalhePageComponent,
      ),
  },
  {
    // FE17: o card "Distorção Idade-Série" abre a área pela primeira aba (Visão geral).
    path: 'distorcao-idade-serie',
    pathMatch: 'full',
    redirectTo: 'distorcao-idade-serie/visao-geral',
  },
  {
    // FE18: visão geral com os dados oficiais da BE16.
    path: 'distorcao-idade-serie/visao-geral',
    loadComponent: () =>
      import('./pages/distorcao-idade-serie/visao-geral-page/distorcao-visao-geral-page.component').then(
        (m) => m.DistorcaoVisaoGeralPageComponent,
      ),
  },
  {
    // FE19 (sprint 6): usa dados fictícios até a BE17.
    path: 'distorcao-idade-serie/analise-temporal',
    loadComponent: () =>
      import('./pages/distorcao-idade-serie/analise-temporal-page/distorcao-analise-temporal-page.component').then(
        (m) => m.DistorcaoAnaliseTemporalPageComponent,
      ),
  },
  {
    // FE20 (sprint 6, condicionado à REQ08): comparação entre municípios, redes ou localizações.
    path: 'distorcao-idade-serie/comparacao',
    loadComponent: () =>
      import('./pages/distorcao-idade-serie/comparacao-page/distorcao-comparacao-page.component').then(
        (m) => m.DistorcaoComparacaoPageComponent,
      ),
  },
  {
    // FE22 (sprint 7, H1 #97): o card "Gastos com Educação" abre a consulta anual.
    path: 'gastos-educacao',
    pathMatch: 'full',
    redirectTo: 'gastos-educacao/consulta-anual',
  },
  {
    path: 'gastos-educacao/consulta-anual',
    loadComponent: () =>
      import('./pages/gastos-educacao/consulta-anual-page/gastos-consulta-anual-page.component').then(
        (m) => m.GastosConsultaAnualPageComponent,
      ),
  },
  {
    path: 'gastos-educacao/analise-temporal',
    loadComponent: () =>
      import('./pages/gastos-educacao/analise-temporal-page/gastos-analise-temporal-page.component').then(
        (m) => m.GastosAnaliseTemporalPageComponent,
      ),
  },
  {
    // FE24 (H3 #109): gastos do município e da região ao lado do indicador de uma escola.
    path: 'gastos-educacao/analise-escola',
    loadComponent: () =>
      import('./pages/gastos-educacao/analise-escola-page/gastos-analise-escola-page.component').then(
        (m) => m.GastosAnaliseEscolaPageComponent,
      ),
  },
];
