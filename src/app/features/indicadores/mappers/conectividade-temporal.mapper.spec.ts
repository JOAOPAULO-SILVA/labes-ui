import { describe, expect, it } from 'vitest';

import amostraEscola from '../mocks/amostra-be24-conectividade-escola.json';
import amostraMunicipio from '../mocks/amostra-be24-conectividade-municipio.json';
import {
  ComparacaoConectividadeResponseDto,
  MunicipioConectividadeTemporalResponseDto,
} from '../models/conectividade-temporal.contrato';
import {
  mapComparacaoConectividadeResponse,
  mapMunicipioConectividadeResponse,
} from './conectividade-temporal.mapper';

/** Respostas reais da BE24 (banco local, 24/12/2026), Cametá, 2023–2025, uma métrica por tipo. */
const MUNICIPIO = amostraMunicipio as MunicipioConectividadeTemporalResponseDto;
const ESCOLA = amostraEscola as ComparacaoConectividadeResponseDto;

describe('mapMunicipioConectividadeResponse (BE24)', () => {
  const visao = mapMunicipioConectividadeResponse(MUNICIPIO);

  it('mantém município, recorte e denominadores de cada ano', () => {
    expect(visao.municipio).toEqual({ codigo: 1502103, nome: 'Cametá' });
    expect(visao.recorte).toEqual({
      rede_ensino: [],
      pibid: null,
      ano_inicio: 2023,
      ano_fim: 2025,
      indicadores: ['in_internet', 'tp_rede_local', 'qt_desktop_aluno'],
    });
    expect(visao.serie.map((p) => [p.ano, p.elegiveis, p.comInformacao, p.cobertura])).toEqual([
      [2023, 224, 222, 99.11],
      [2024, 224, 218, 97.32],
      [2025, 226, 221, 97.79],
    ]);
  });

  it('cada tipo de métrica fica com os seus campos', () => {
    const ano2025 = visao.serie[2].metricas;
    expect(ano2025['in_internet']).toMatchObject({
      tipo: 'presenca',
      presentes: 156,
      validas: 221,
      percentual: 70.59,
      categorias: [],
      total: null,
    });
    expect(ano2025['qt_desktop_aluno']).toMatchObject({
      tipo: 'quantidade',
      unidade: 'equipamentos',
      total: 210,
      mediaPorEscola: 0.95,
      escolasComValorExtremo: 0,
      percentual: null,
    });
    expect(ano2025['tp_rede_local'].categorias.map((c) => [c.codigo, c.percentual])).toEqual([
      [0, 7.97],
      [1, 12.32],
      [2, 63.77],
      [3, 15.94],
    ]);
  });
});

describe('mapComparacaoConectividadeResponse (BE24)', () => {
  const comparacao = mapComparacaoConectividadeResponse(ESCOLA);

  it('mapeia escola, pares e a posição da escola em cada métrica', () => {
    expect(comparacao.escola).toEqual({ codigo: 15068293, nome: 'E M E F CORONEL RAIMUNDO LEAO' });
    expect(comparacao.recorte.rede_ensino).toEqual(['Municipal']);
    const p2025 = comparacao.serie[2];
    expect(p2025).toMatchObject({
      ano: 2025,
      situacao: 'disponivel',
      municipioReferencia: { codigo: 1502103, nome: 'Cametá' },
      paresElegiveis: 203,
      paresComInformacao: 198,
    });
    expect(p2025.escola['in_internet']).toMatchObject({ valor: 1, informacaoDisponivel: true });
    expect(p2025.escola['tp_rede_local'].descricao).toBe('Rede local a cabo e wireless');
    expect(p2025.referencia?.['in_internet']).toMatchObject({
      percentual: 67.17,
      escolaPercentual: 100,
      diferencaPontos: 32.83,
    });
    expect(p2025.referencia?.['qt_desktop_aluno']).toMatchObject({
      mediaPorEscola: 0.57,
      diferencaMedia: 0.43,
    });
  });
});
