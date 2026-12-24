import { defineConfig } from 'vitest/config';

/**
 * Configuração extra do Vitest, lida pelo builder `@angular/build:unit-test` (`runnerConfig: true`
 * no angular.json). O builder continua definindo ambiente, arquivos e reporters.
 *
 * Os testes rodam em paralelo, um worker por núcleo, cada um com jsdom e o TestBed. Em máquinas com
 * pouca memória a suíte completa deixa alguns testes lentos (os que carregam rotas sob demanda
 * passam dos 20 s), embora passem sozinhos. O limite global evita aumentar teste a teste.
 */
export default defineConfig({
  test: {
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
