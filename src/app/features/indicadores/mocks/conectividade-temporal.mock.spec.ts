import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { mapComparacaoConectividadeResponse } from '../mappers/conectividade-temporal.mapper';
import { CHAVES_METRICAS_CONECTIVIDADE } from '../models/conectividade-temporal.models';
import { EscolaBuscaModel } from '../models/infraestrutura.models';
import {
  gerarComparacaoConectividadeFicticia,
  gerarMunicipioConectividadeFicticio,
} from './conectividade-temporal.mock';

const BELEM = { co_municipio: 1501402, no_municipio: 'Belém' };
const CAMETA = { co_municipio: 1502103, no_municipio: 'Cametá' };
const BREVES = { co_municipio: 1501808, no_municipio: 'Breves' };
/** Belém tem código múltiplo de 7 (2023 sem informação); Santarém não. */
const SANTAREM = { co_municipio: 1506807, no_municipio: 'Santarém' };
const PERIODO = { ano_inicio: 2022, ano_fim: 2025 };

const escola = (co_entidade: number, m = SANTAREM): EscolaBuscaModel => ({
  co_entidade,
  nome: `Escola ${co_entidade}`,
  municipio: m.no_municipio,
  codigoMunicipio: m.co_municipio,
  dependencia: 'Municipal',
  localizacao: null,
});

function falha(gerar: () => unknown): { status: number; code: string } | null {
  try {
    gerar();
    return null;
  } catch (erro) {
    const http = erro as HttpErrorResponse;
    return { status: http.status, code: http.error?.code };
  }
}

describe('gerarMunicipioConectividadeFicticio', () => {
  it('é determinístico, traz todos os anos e as 17 métricas quando não há recorte', () => {
    const a = gerarMunicipioConectividadeFicticio(BELEM, PERIODO);
    expect(a).toEqual(gerarMunicipioConectividadeFicticio(BELEM, PERIODO));
    expect(a.descricao).toBe('analise_temporal_conectividade_municipio');
    expect(a.data.serie.map((p) => p.ano)).toEqual([2022, 2023, 2024, 2025]);
    expect(Object.keys(a.data.serie[0].indicadores)).toEqual([...CHAVES_METRICAS_CONECTIVIDADE]);
  });

  it('agrega cada tipo com as regras da BE24', () => {
    for (const ponto of gerarMunicipioConectividadeFicticio(BELEM, PERIODO).data.serie) {
      expect(ponto.quantidade_escolas_com_informacao + ponto.quantidade_escolas_sem_dados).toBe(
        ponto.quantidade_escolas_elegiveis,
      );
      for (const item of Object.values(ponto.indicadores)) {
        expect(item.quantidade_escolas_validas + item.quantidade_escolas_sem_dados).toBe(
          item.quantidade_escolas_elegiveis,
        );
        if (item.tipo === 'presenca') {
          expect(item.categorias).toBeNull();
          expect(item.quantidade_total).toBeNull();
        }
        if (item.tipo === 'quantidade') expect(item.percentual_presentes).toBeNull();
        if (item.tipo === 'categoria') {
          const soma = item.categorias!.reduce((t, c) => t + c.quantidade_escolas, 0);
          expect(soma).toBe(item.quantidade_escolas_validas);
        }
      }
    }
  });

  it('rede Federal é denominador zero e município múltiplo de 7 não tem 2023', () => {
    const federal = gerarMunicipioConectividadeFicticio(BELEM, {
      ...PERIODO,
      rede_ensino: ['Federal'],
    });
    expect(federal.data.serie.every((p) => p.situacao === 'denominador_zero')).toBe(true);
    expect(federal.data.serie[0].cobertura_informacao_percentual).toBeNull();

    const multiploDe7 = { co_municipio: 1500107, no_municipio: 'Abaetetuba' };
    expect(multiploDe7.co_municipio % 7).toBe(0);
    const serie = gerarMunicipioConectividadeFicticio(multiploDe7, PERIODO).data.serie;
    expect(serie.find((p) => p.ano === 2023)?.situacao).toBe('sem_dados');
    expect(serie.find((p) => p.ano === 2024)?.situacao).toBe('com_dados');
  });

  it('Cametá tem zero declarado em tablets e Breves simula falha', () => {
    const cameta = gerarMunicipioConectividadeFicticio(CAMETA, {
      ...PERIODO,
      indicadores: ['in_tablet_aluno', 'qt_tablet_aluno'],
    });
    for (const p of cameta.data.serie) {
      expect(p.indicadores['in_tablet_aluno'].percentual_presentes).toBe(0);
      expect(p.indicadores['in_tablet_aluno'].quantidade_escolas_validas).toBeGreaterThan(0);
      expect(p.indicadores['qt_tablet_aluno'].quantidade_total).toBe(0);
    }
    expect(falha(() => gerarMunicipioConectividadeFicticio(BREVES, PERIODO))).toEqual({
      status: 503,
      code: 'warehouse_unavailable',
    });
  });

  it('valida o intervalo e as métricas como a API (422)', () => {
    expect(
      falha(() => gerarMunicipioConectividadeFicticio(BELEM, { ano_inicio: 2024, ano_fim: 2024 })),
    ).toMatchObject({ status: 422 });
    expect(
      falha(() => gerarMunicipioConectividadeFicticio(BELEM, { ...PERIODO, indicadores: ['x'] })),
    ).toMatchObject({ status: 422 });
    expect(
      gerarMunicipioConectividadeFicticio(BELEM, { ano_inicio: 2024, ano_fim: 2025 }).data.serie,
    ).toHaveLength(2);
  });

  it('PIBID recorta as escolas elegíveis', () => {
    const todas = gerarMunicipioConectividadeFicticio(BELEM, PERIODO).data.serie[0];
    const com = gerarMunicipioConectividadeFicticio(BELEM, { ...PERIODO, pibid: true }).data
      .serie[0];
    const sem = gerarMunicipioConectividadeFicticio(BELEM, { ...PERIODO, pibid: false }).data
      .serie[0];
    expect(com.quantidade_escolas_elegiveis + sem.quantidade_escolas_elegiveis).toBe(
      todas.quantidade_escolas_elegiveis,
    );
  });
});

describe('gerarComparacaoConectividadeFicticia', () => {
  it('exige três anos, como a rota da escola', () => {
    expect(
      falha(() =>
        gerarComparacaoConectividadeFicticia(escola(15012345), { ano_inicio: 2024, ano_fim: 2025 }),
      ),
    ).toMatchObject({ status: 422 });
  });

  it('compara a escola com os pares e calcula as diferenças por tipo', () => {
    const c = mapComparacaoConectividadeResponse(
      gerarComparacaoConectividadeFicticia(escola(15012345), PERIODO),
    );
    for (const p of c.serie) {
      expect(p.situacao).toBe('disponivel');
      const internet = p.referencia!['in_internet'];
      if (internet.escolaPercentual !== null && internet.percentual !== null) {
        expect(internet.diferencaPontos).toBeCloseTo(
          internet.escolaPercentual - internet.percentual,
          2,
        );
      }
      const desktops = p.referencia!['qt_desktop_aluno'];
      const valor = p.escola['qt_desktop_aluno'].valor;
      if (valor !== null && desktops.mediaPorEscola !== null) {
        expect(desktops.diferencaMedia).toBeCloseTo(valor - desktops.mediaPorEscola, 2);
      }
      expect(p.referencia!['tp_rede_local'].diferencaPontos).toBeNull();
    }
  });

  it('cobre lacuna (INEP múltiplo de 11), valor extremo (múltiplo de 17) e falta de pares', () => {
    const lacuna = gerarComparacaoConectividadeFicticia(
      escola(15012347 - (15012347 % 11)),
      PERIODO,
    );
    const p2024 = lacuna.data.serie.find((p) => p.ano === 2024)!;
    expect(p2024.situacao).toBe('escola_sem_dados');
    expect(p2024.comparacao_municipal).toBeNull();

    const inepExtremo = 15012345 - (15012345 % 17);
    const extremo = mapComparacaoConectividadeResponse(
      gerarComparacaoConectividadeFicticia(escola(inepExtremo), PERIODO),
    ).serie.find((p) => p.ano === 2025)!;
    if (extremo.escola['qt_tablet_aluno'].valor !== null) {
      expect(extremo.escola['qt_tablet_aluno'].extremo).toBe(true);
      expect(extremo.referencia!['qt_tablet_aluno'].diferencaMedia).toBeNull();
    }

    const federal = gerarComparacaoConectividadeFicticia(escola(15012345), {
      ...PERIODO,
      rede_ensino: ['Federal'],
    });
    expect(federal.data.serie.every((p) => p.situacao === 'sem_pares_municipio')).toBe(true);
  });

  it('Breves falha e escola sem município é not_found', () => {
    expect(
      falha(() => gerarComparacaoConectividadeFicticia(escola(15012345, BREVES), PERIODO)),
    ).toEqual({
      status: 503,
      code: 'warehouse_unavailable',
    });
    expect(
      falha(() =>
        gerarComparacaoConectividadeFicticia(
          { ...escola(15012345), codigoMunicipio: null, municipio: null },
          PERIODO,
        ),
      ),
    ).toMatchObject({ status: 404 });
  });
});
