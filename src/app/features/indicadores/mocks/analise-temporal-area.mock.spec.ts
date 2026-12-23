import { describe, expect, it } from 'vitest';

import { EscolaBuscaModel, RecorteMunicipioModel } from '../models/infraestrutura.models';
import { AREA_ACESSIBILIDADE, AREA_CONECTIVIDADE } from '../utils/area-analise-temporal';
import {
  gerarComparacaoAreaFicticia,
  gerarVisaoMunicipioAreaFicticia,
} from './analise-temporal-area.mock';

const ACESSIBILIDADE = {
  area: 'acessibilidade',
  indicadores: AREA_ACESSIBILIDADE.indicadores,
  semente: AREA_ACESSIBILIDADE.semente,
};

const escola = (co_entidade: number): EscolaBuscaModel => ({
  co_entidade,
  nome: `Escola ${co_entidade}`,
  municipio: 'Belém',
  codigoMunicipio: 1501402,
  dependencia: 'Municipal',
  localizacao: null,
});

const RECORTE = { rede_ensino: [], ano_inicio: 2022, ano_fim: 2025 };

describe('gerarComparacaoAreaFicticia', () => {
  it('é determinístico e calcula o índice só com os indicadores válidos', () => {
    const a = gerarComparacaoAreaFicticia(ACESSIBILIDADE, escola(15012345), RECORTE);
    const b = gerarComparacaoAreaFicticia(ACESSIBILIDADE, escola(15012345), RECORTE);
    expect(a).toEqual(b);
    expect(a.metodologia.indicadores).toHaveLength(10);
    expect(a.metodologia.anos).toEqual([2022, 2023, 2024, 2025]);

    for (const p of a.serie) {
      const valores = Object.values(p.composicao_escola);
      const validos = valores.filter((v) => v !== null).length;
      const presentes = valores.filter((v) => v === 1).length;
      expect(p.total_indicadores).toBe(10);
      expect(p.quantidade_indicadores_validos).toBe(validos);
      expect(p.quantidade_indicadores_presentes).toBe(presentes);
      if (validos > 0) {
        expect(p.indice_escola_percentual).toBeCloseTo((100 * presentes) / validos, 2);
      }
      expect(Object.keys(p.composicao_municipal ?? {})).toEqual([...ACESSIBILIDADE.indicadores]);
    }
  });

  it('muda os valores entre as áreas', () => {
    const conectividade = {
      area: 'conectividade',
      indicadores: AREA_CONECTIVIDADE.indicadores,
      semente: AREA_CONECTIVIDADE.semente,
    };
    const a = gerarComparacaoAreaFicticia(ACESSIBILIDADE, escola(15012345), RECORTE);
    const c = gerarComparacaoAreaFicticia(conectividade, escola(15012345), RECORTE);
    expect(c.metodologia.total_indicadores).toBe(13);
    expect(c.serie.map((p) => p.media_municipal_percentual)).not.toEqual(
      a.serie.map((p) => p.media_municipal_percentual),
    );
  });

  it('cobre lacuna (INEP múltiplo de 11), cobertura reduzida e falta de pares', () => {
    const lacuna = gerarComparacaoAreaFicticia(ACESSIBILIDADE, escola(11 * 1_400_000), RECORTE);
    const ponto2024 = lacuna.serie.find((p) => p.ano === 2024)!;
    expect(ponto2024.registro_historico_disponivel).toBe(false);
    expect(ponto2024.indice_escola_percentual).toBeNull();

    const pouca = gerarComparacaoAreaFicticia(ACESSIBILIDADE, escola(13 * 1_200_001), RECORTE);
    expect(pouca.serie.some((p) => p.cobertura_indicadores_reduzida)).toBe(true);

    const federal = gerarComparacaoAreaFicticia(ACESSIBILIDADE, escola(15012345), {
      ...RECORTE,
      rede_ensino: ['Federal'],
    });
    expect(federal.serie.every((p) => p.composicao_municipal === null)).toBe(true);
    expect(federal.serie.every((p) => p.media_municipal_percentual === null)).toBe(true);
  });
});

describe('gerarVisaoMunicipioAreaFicticia', () => {
  const recorte: RecorteMunicipioModel = {
    ...RECORTE,
    indicadores: ['in_acessibilidade_rampas', 'in_acessibilidade_elevador', 'in_internet'],
  };

  it('devolve só os indicadores da área pedidos e a média deles', () => {
    const visao = gerarVisaoMunicipioAreaFicticia(
      ACESSIBILIDADE,
      { co_municipio: 1501402, no_municipio: 'Belém' },
      recorte,
    );
    expect(visao.filtros.indicadores).toEqual([
      'in_acessibilidade_rampas',
      'in_acessibilidade_elevador',
    ]);
    const ponto = visao.serie.find((p) => p.situacao === 'com_dados')!;
    const percentuais = Object.values(ponto.indicadores).map((i) => i.percentual_presentes!);
    expect(ponto.cobertura_media_percentual).toBeCloseTo(
      percentuais.reduce((a, b) => a + b, 0) / percentuais.length,
      1,
    );
  });

  it('rede Federal é denominador zero e município múltiplo de 7 não tem 2023', () => {
    const federal = gerarVisaoMunicipioAreaFicticia(
      ACESSIBILIDADE,
      { co_municipio: 1501402, no_municipio: 'Belém' },
      { ...recorte, rede_ensino: ['Federal'] },
    );
    expect(federal.serie.every((p) => p.situacao === 'denominador_zero')).toBe(true);

    const semDados = gerarVisaoMunicipioAreaFicticia(
      ACESSIBILIDADE,
      { co_municipio: 7 * 214_500, no_municipio: 'Teste' },
      recorte,
    );
    expect(semDados.serie.find((p) => p.ano === 2023)?.situacao).toBe('sem_dados');
    expect(semDados.serie.find((p) => p.ano === 2024)?.situacao).toBe('com_dados');
  });
});
