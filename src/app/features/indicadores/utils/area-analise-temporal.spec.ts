import { describe, expect, it } from 'vitest';

import { TEXTOS_COMPARACAO } from '../mappers/comparacao-grafico.mapper';
import { TEXTOS_MUNICIPIO } from '../mappers/visao-municipio.mapper';
import {
  AREA_ACESSIBILIDADE,
  AREA_CONECTIVIDADE,
  AREA_INFRAESTRUTURA,
} from './area-analise-temporal';

/** Só os textos (funções de texto não entram no JSON). */
const comoTexto = (valor: unknown): string => JSON.stringify(valor);

describe('area-analise-temporal', () => {
  it('infraestrutura mantém exatamente os textos de antes', () => {
    expect(comoTexto(AREA_INFRAESTRUTURA.textosEscola)).toBe(comoTexto(TEXTOS_COMPARACAO));
    expect(comoTexto(AREA_INFRAESTRUTURA.textosMunicipio)).toBe(comoTexto(TEXTOS_MUNICIPIO));
    expect(AREA_INFRAESTRUTURA.indicadores).toHaveLength(17);
    expect(AREA_INFRAESTRUTURA.avisoFicticio).toBeNull();
  });

  it('acessibilidade usa os 10 indicadores sim/não, todos com rótulo', () => {
    expect(AREA_ACESSIBILIDADE.indicadores).toHaveLength(10);
    expect(AREA_ACESSIBILIDADE.indicadores).not.toContain('in_acessibilidade_inexistente');
    for (const chave of AREA_ACESSIBILIDADE.indicadores) {
      expect(AREA_ACESSIBILIDADE.labels[chave]).toBeTruthy();
    }
  });

  it('conectividade usa os 13 indicadores sim/não, todos com rótulo', () => {
    expect(AREA_CONECTIVIDADE.indicadores).toHaveLength(13);
    expect(AREA_CONECTIVIDADE.indicadores.every((c) => c.startsWith('in_'))).toBe(true);
    for (const chave of AREA_CONECTIVIDADE.indicadores) {
      expect(AREA_CONECTIVIDADE.labels[chave]).toBeTruthy();
    }
  });

  it.each([AREA_ACESSIBILIDADE, AREA_CONECTIVIDADE])(
    '$nome não cita infraestrutura nos textos e avisa que os dados são fictícios',
    (area) => {
      const textos = comoTexto([
        area.textosEscola,
        area.textosMunicipio,
        area.textosComparacaoMultipla,
      ]).toLowerCase();
      expect(textos).not.toContain('infraestrutura');
      expect(textos).toContain(area.area);
      expect(area.textosEscola.titulo).toBe(`${area.nome} • Análise Temporal`);
      expect(area.avisoFicticio).toContain('simulados');
      expect(area.abas.map((a) => a.rota)).toEqual([
        `/indicadores/${area.area}/analise-temporal`,
        `/indicadores/${area.area}/analise-temporal/municipio`,
        `/indicadores/${area.area}/analise-temporal/panorama`,
      ]);
    },
  );
});
