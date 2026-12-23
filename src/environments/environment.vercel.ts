export const environment = {
  production: true,
  apiUrl: 'https://labes-api-olw6.onrender.com',
  /** Distorção Idade-Série: prévia fictícia até o Render publicar a BE16/BE17. */
  distorcaoFicticia: false,
  /** Gastos com Educação (FE22): `false` consome a BE19 (#99), já publicada. */
  gastosFicticio: false,
  /** Gastos com Educação, série temporal (FE23): `false` consome a BE20 (#104), já publicada. */
  gastosSerieFicticia: false,
  /**
   * Gastos com Educação, Análise por Escola (FE24): `true` usa dados fictícios no formato da BE21
   * (#115) até ela chegar à main do labes-api e ao Render; depois, `false` consome a API.
   */
  gastosEscolaFicticia: true,
} as const;
