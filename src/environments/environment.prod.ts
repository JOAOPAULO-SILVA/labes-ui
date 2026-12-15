export const environment = {
  production: true,
  apiUrl: 'http://72.60.7.65:8000',
  /** Distorção Idade-Série: prévia fictícia até a API publicada ter a BE16/BE17. */
  distorcaoFicticia: false,
  /** Gastos com Educação (FE22): `false` consome a BE19 (#99), já publicada. */
  gastosFicticio: false,
  /** Gastos com Educação, série temporal (FE23): prévia fictícia até a BE20 (#104) ser publicada. */
  gastosSerieFicticia: true,
} as const;
