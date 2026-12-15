export const environment = {
  production: true,
  apiUrl: 'https://labes-api-olw6.onrender.com',
  /** Distorção Idade-Série: prévia fictícia até o Render publicar a BE16/BE17. */
  distorcaoFicticia: false,
  /** Gastos com Educação (FE22): `false` consome a BE19 (#99), já publicada. */
  gastosFicticio: false,
  /** Gastos com Educação, série temporal (FE23): prévia fictícia até a BE20 (#104) ser publicada. */
  gastosSerieFicticia: true,
} as const;
