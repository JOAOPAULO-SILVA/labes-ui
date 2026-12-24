import { AbaAnaliseTemporal } from '../../components/abas-analise-temporal/abas-analise-temporal.component';

/**
 * Visões de Gastos com Educação. As abas mantêm a consulta da URL: o município escolhido em
 * uma visão continua selecionado na outra.
 */
export const ABAS_GASTOS_EDUCACAO: readonly AbaAnaliseTemporal[] = [
  {
    rotulo: 'Consulta anual',
    rota: '/indicadores/gastos-educacao/consulta-anual',
    icone: 'pi-table',
  },
  {
    rotulo: 'Análise temporal',
    rota: '/indicadores/gastos-educacao/analise-temporal',
    icone: 'pi-chart-line',
  },
  {
    rotulo: 'Análise por Escola',
    rota: '/indicadores/gastos-educacao/analise-escola',
    icone: 'pi-building',
  },
  {
    rotulo: 'Explorador',
    rota: '/indicadores/gastos-educacao/explorador',
    icone: 'pi-sitemap',
  },
];
