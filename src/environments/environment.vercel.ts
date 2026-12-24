export const environment = {
  production: true,
  apiUrl: 'https://labes-api-olw6.onrender.com',
  /** Distorção Idade-Série: prévia fictícia até o Render publicar a BE16/BE17. */
  distorcaoFicticia: false,
  /**
   * Análise temporal de Acessibilidade (FE27/FE28) e Conectividade (FE29/FE30): `false` consome a
   * BE23 e a BE24. As rotas da escola devolvem 500 na main do back de 24/12 e a tela mostra o erro
   * até o back corrigir. Acessibilidade continua simulada na visão Município, que a BE23 não tem.
   * Ver docs/contratos/acessibilidade-conectividade-be23-be24.md.
   */
  acessibilidadeTemporalFicticia: false,
  conectividadeTemporalFicticia: false,
  /** Gastos com Educação (FE22): `false` consome a BE19 (#99), já publicada. */
  gastosFicticio: false,
  /** Gastos com Educação, série temporal (FE23): `false` consome a BE20 (#104), já publicada. */
  gastosSerieFicticia: false,
  /** Gastos com Educação, Análise por Escola (FE24): `false` consome a BE21 (#115), já publicada. */
  gastosEscolaFicticia: false,
} as const;
