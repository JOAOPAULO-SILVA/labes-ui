export const environment = {
  production: false,
  apiUrl: 'http://localhost:8000',
  /** Distorção Idade-Série: `false` consome a BE16/BE17 do labes-api (feature/sprint6-dados). */
  distorcaoFicticia: false,
  /** Gastos com Educação (FE22): `false` consome a BE19 (#99), já publicada. */
  gastosFicticio: false,
  /** Gastos com Educação, série temporal (FE23): `false` consome a BE20 (#104), já publicada. */
  gastosSerieFicticia: false,
  /** Gastos com Educação, Análise por Escola (FE24): `false` consome a BE21 (#115), já publicada. */
  gastosEscolaFicticia: false,
  /**
   * Gastos com Educação, Explorador (FE25/FE26): `false` consome a BE22 (#117), já na main do back.
   * A rota depende da visão da DAD16 no banco publicado: sem ela responde 503 e a tela mostra o
   * erro. `true` volta aos dados simulados. Ver `docs/contratos/gastos-educacao-explorador-be22.md`.
   */
  gastosExploradorFicticio: false,
} as const;
