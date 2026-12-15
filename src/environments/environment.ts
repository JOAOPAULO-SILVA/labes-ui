export const environment = {
  production: false,
  apiUrl: 'http://localhost:8000',
  /** Distorção Idade-Série: `false` consome a BE16/BE17 do labes-api (feature/sprint6-dados). */
  distorcaoFicticia: false,
  /** Gastos com Educação (FE22): prévia fictícia até a BE19 (#99) ser publicada. */
  gastosFicticio: true,
  /** Gastos com Educação, série temporal (FE23): prévia fictícia até a BE20 (#104) ser publicada. */
  gastosSerieFicticia: true,
} as const;
