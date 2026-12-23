export const environment = {
  production: true,
  apiUrl: 'https://labes-api-olw6.onrender.com',
  /** Distorção Idade-Série: prévia fictícia até o Render publicar a BE16/BE17. */
  distorcaoFicticia: false,
  /** Gastos com Educação (FE22): `false` consome a BE19 (#99), já publicada. */
  gastosFicticio: false,
  /** Gastos com Educação, série temporal (FE23): `false` consome a BE20 (#104), já publicada. */
  gastosSerieFicticia: false,
  /** Gastos com Educação, Análise por Escola (FE24): `false` consome a BE21 (#115), já publicada. */
  gastosEscolaFicticia: false,
  /**
   * Gastos com Educação, Explorador (FE25/FE26): `true` até a BE22 (#117) ser publicada. A tela usa
   * dados simulados no formato proposto em `docs/contratos/gastos-educacao-explorador-be22.md`.
   */
  gastosExploradorFicticio: true,
} as const;
