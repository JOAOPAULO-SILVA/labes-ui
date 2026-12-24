import { describe, expect, it } from 'vitest';

import { TEXTOS_COMPARACAO } from '../mappers/comparacao-grafico.mapper';
import { TEXTOS_MUNICIPIO } from '../mappers/visao-municipio.mapper';
import { AREA_ACESSIBILIDADE, AREA_INFRAESTRUTURA } from './area-analise-temporal';

/** Só os textos (funções de texto não entram no JSON). */
const comoTexto = (valor: unknown): string => JSON.stringify(valor);

describe('area-analise-temporal', () => {
  it('infraestrutura mantém exatamente os textos de antes', () => {
    expect(comoTexto(AREA_INFRAESTRUTURA.textosEscola)).toBe(comoTexto(TEXTOS_COMPARACAO));
    expect(comoTexto(AREA_INFRAESTRUTURA.textosMunicipio)).toBe(comoTexto(TEXTOS_MUNICIPIO));
    expect(AREA_INFRAESTRUTURA.indicadores).toHaveLength(17);
    expect(AREA_INFRAESTRUTURA.avisoFicticio).toEqual({ escola: null, municipio: null });
    expect(AREA_INFRAESTRUTURA.minimoAnosEscola).toBe(2);
  });

  it('acessibilidade usa as 15 métricas da BE23, na ordem da API, todas com rótulo', () => {
    expect(AREA_ACESSIBILIDADE.indicadores).toHaveLength(15);
    expect(AREA_ACESSIBILIDADE.indicadores[5]).toBe('qt_salas_utilizadas_acessiveis');
    expect(AREA_ACESSIBILIDADE.indicadores).toContain('in_acessibilidade_inexistente');
    for (const chave of AREA_ACESSIBILIDADE.indicadores) {
      expect(AREA_ACESSIBILIDADE.labels[chave]).toBeTruthy();
    }
  });

  it('acessibilidade segue a BE23: sem seletor, referência na rede da escola e 3 anos', () => {
    expect(AREA_ACESSIBILIDADE.seletorEscola).toBeNull();
    expect(AREA_ACESSIBILIDADE.referenciaNaRedeDaEscola).toBe(true);
    expect(AREA_ACESSIBILIDADE.minimoAnosEscola).toBe(3);
  });

  it('acessibilidade não cita infraestrutura e avisa nas duas abas que os dados são fictícios', () => {
    const area = AREA_ACESSIBILIDADE;
    const textos = comoTexto([
      area.textosEscola,
      area.textosMunicipio,
      area.textosComparacaoMultipla,
    ]).toLowerCase();
    expect(textos).not.toContain('infraestrutura');
    expect(textos).toContain(area.area);
    expect(area.textosEscola.titulo).toBe(`${area.nome} • Análise Temporal`);
    expect(area.avisoFicticio.escola).toContain('simulados');
    expect(area.avisoFicticio.municipio).toContain('sem a rota da visão Município');
    expect(area.abas.map((a) => a.rota)).toEqual([
      `/indicadores/${area.area}/analise-temporal`,
      `/indicadores/${area.area}/analise-temporal/municipio`,
      `/indicadores/${area.area}/analise-temporal/panorama`,
    ]);
  });
});
