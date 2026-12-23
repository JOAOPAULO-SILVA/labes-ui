export const environment = {
  production: false,
  apiUrl: 'http://localhost:8000',
  /** Distorção Idade-Série: `false` consome a BE16/BE17 do labes-api (feature/sprint6-dados). */
  distorcaoFicticia: false,
  /**
   * Análise temporal de Acessibilidade e Conectividade (FE27–FE30): `true` usa dados simulados
   * até a BE23 e a BE24 estarem no Render. Proposta das rotas em
   * docs/contratos/acessibilidade-conectividade-be23-be24.md.
   */
  acessibilidadeTemporalFicticia: true,
  conectividadeTemporalFicticia: true,
  /** Gastos com Educação (FE22): `false` consome a BE19 (#99), já publicada. */
  gastosFicticio: false,
  /** Gastos com Educação, série temporal (FE23): `false` consome a BE20 (#104), já publicada. */
  gastosSerieFicticia: false,
} as const;
