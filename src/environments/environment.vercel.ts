export const environment = {
  production: true,
  apiUrl: 'https://labes-api-olw6.onrender.com',
  /** Distorção Idade-Série: prévia fictícia até o Render publicar a BE16/BE17. */
  distorcaoFicticia: false,
  /**
   * Análise temporal de Acessibilidade (FE27/FE28) e Conectividade (FE29/FE30): `true` usa dados
   * simulados até a BE23 e a BE24 serem conferidas no Render (as rotas da escola devolvem 500 na
   * main de 24/12). Ver docs/contratos/acessibilidade-conectividade-be23-be24.md.
   */
  acessibilidadeTemporalFicticia: true,
  conectividadeTemporalFicticia: true,
  /** Gastos com Educação (FE22): `false` consome a BE19 (#99), já publicada. */
  gastosFicticio: false,
  /** Gastos com Educação, série temporal (FE23): `false` consome a BE20 (#104), já publicada. */
  gastosSerieFicticia: false,
} as const;
