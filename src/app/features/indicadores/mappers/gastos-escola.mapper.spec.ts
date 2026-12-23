import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import amostras from '../mocks/gastos-escola-be21.json';
import { GastosEscolaResponseDto } from '../models/gastos-educacao.contrato';
import {
  MENSAGEM_ESCOLA_SEM_VINCULO,
  mapComparacaoGastosEscola,
  mapErroGastosEscola,
} from './gastos-escola.mapper';

/** Respostas capturadas da rota real da BE21 (ver `_origem` no JSON). */
const COMPLETA = amostras.completa as GastosEscolaResponseDto;
const SEM_PARES = amostras.semPares as GastosEscolaResponseDto;

/** Cópia da resposta real com um ponto alterado. */
function comPonto(
  indice: number,
  alteracao: (p: GastosEscolaResponseDto['data']['pontos'][number]) => void,
): GastosEscolaResponseDto {
  const copia = structuredClone(COMPLETA);
  alteracao(copia.data.pontos[indice]);
  return copia;
}

describe('gastos-escola.mapper (FE24, contrato da BE21)', () => {
  it('lê a resposta real da BE21: escola, município, região, classificação e fontes', () => {
    const m = mapComparacaoGastosEscola(COMPLETA, false);
    expect(m.escola).toEqual({ codigo: 15000001, nome: 'Escola teste' });
    expect(m.municipio).toEqual({ codigo: 1504604, nome: 'Mocajuba' });
    expect(m.regiaoImediata).toBe('Cametá');
    expect(m.conta).toBe('12.361');
    expect(m.classificacao).toBe('Ensino Fundamental');
    expect(m.indicador).toBe('infraestrutura');
    expect(m.rotuloIndicador).toBe('Infraestrutura');
    expect([m.anoInicio, m.anoFim]).toEqual([2024, 2025]);
    expect(m.fonteFinanceira).toEqual({
      nome: 'DCA/Siconfi',
      anexo: 'I-E',
      dataCarga: COMPLETA.data.pontos[0].gasto_municipal.data_carga,
      estagio: 'liquidada',
      recorteContabil: 'exceto_intraorcamentarias',
    });
    expect(m.fonteTerritorial).toContain('IBGE');
    expect(m.fonteEscolar).toContain('Censo Escolar');
    expect(m.ficticio).toBe(false);
  });

  it('converte os decimais em texto e mantém os pares da média regional', () => {
    const [p2024] = mapComparacaoGastosEscola(COMPLETA, false).pontos;
    expect(p2024).toEqual({
      ano: 2024,
      gastoMunicipal: 68_799_916.83,
      disponibilidadeGasto: 'declarado',
      referenciaRegional: {
        media: 145_951_631.99,
        unidade: 'BRL',
        disponibilidade: 'disponivel',
        paresValidos: 3,
        paresElegiveis: 3,
      },
      municipiosComDados: [1502103, 1504000, 1505205],
      indiceEscola: 100,
      situacaoEscola: 'disponivel',
      referenciaEscolas: {
        media: 50,
        unidade: '%',
        disponibilidade: 'disponivel',
        paresValidos: 2,
        paresElegiveis: 2,
      },
      comparavel: true,
    });
  });

  it('ano sem anexo continua sem valor (não vira zero) e não é comparável', () => {
    const p2025 = mapComparacaoGastosEscola(COMPLETA, false).pontos[1];
    expect(p2025.ano).toBe(2025);
    expect(p2025.gastoMunicipal).toBeNull();
    expect(p2025.disponibilidadeGasto).toBe('anexo_sem_linhas');
    expect(p2025.indiceEscola).toBeNull();
    expect(p2025.situacaoEscola).toBe('sem_dados');
    expect(p2025.referenciaEscolas).toMatchObject({
      media: null,
      disponibilidade: 'sem_pares_validos',
      paresValidos: 0,
      paresElegiveis: 2,
    });
    expect(p2025.comparavel).toBe(false);
  });

  it('região sem outro município do SIE: sem média regional e sem pares', () => {
    const m = mapComparacaoGastosEscola(SEM_PARES, false);
    expect(m.regiaoImediata).toBe('Bragança');
    expect(m.classificacao).toBe('Educação (total da função)');
    expect(m.pontos.map((p) => p.gastoMunicipal)).toEqual([198_818_033.77, 209_533_330.71]);
    for (const p of m.pontos) {
      expect(p.referenciaRegional).toMatchObject({ media: null, disponibilidade: 'sem_pares' });
      expect(p.municipiosComDados).toEqual([]);
      expect(p.comparavel).toBe(false);
    }
  });

  it('zero declarado continua zero', () => {
    const dto = comPonto(0, (p) => {
      p.gasto_municipal.valor = '0.00';
    });
    const p = mapComparacaoGastosEscola(dto, false).pontos[0];
    expect(p.gastoMunicipal).toBe(0);
    expect(p.disponibilidadeGasto).toBe('declarado');
    expect(p.comparavel).toBe(true);
  });

  it('valor declarado ausente ou ilegível vira "sem valor", nunca zero', () => {
    for (const valor of [null, '', 'abc']) {
      const dto = comPonto(0, (p) => {
        p.gasto_municipal.valor = valor;
      });
      const p = mapComparacaoGastosEscola(dto, false).pontos[0];
      expect(p.gastoMunicipal).toBeNull();
      expect(p.disponibilidadeGasto).toBe('sem_valor');
      expect(p.comparavel).toBe(false);
    }
  });

  it('referência "disponível" sem média numérica é tratada como sem pares válidos', () => {
    const dto = comPonto(0, (p) => {
      p.referencia_regional.media = null;
    });
    const ref = mapComparacaoGastosEscola(dto, false).pontos[0].referenciaRegional;
    expect(ref).toMatchObject({ media: null, disponibilidade: 'sem_pares_validos' });
  });

  it('índice fora de 0 a 100 é descartado e a escola fica sem dados no ano', () => {
    const dto = comPonto(0, (p) => {
      p.indicador_escola_percentual = '120';
    });
    const p = mapComparacaoGastosEscola(dto, false).pontos[0];
    expect(p.indiceEscola).toBeNull();
    expect(p.situacaoEscola).toBe('sem_dados');
    expect(p.comparavel).toBe(false);
  });

  it('escola sem vínculo no ano: sem índice, mesmo se a API mandar um número', () => {
    const dto = comPonto(0, (p) => {
      p.situacao_escola = 'sem_vinculo';
      p.indicador_escola_percentual = '80.00';
      p.referencia_escolas = {
        media: null,
        unidade: '%',
        disponibilidade: 'lacuna',
        pares_validos: 0,
        pares_elegiveis: null,
      };
    });
    const p = mapComparacaoGastosEscola(dto, false).pontos[0];
    expect(p.indiceEscola).toBeNull();
    expect(p.situacaoEscola).toBe('sem_vinculo');
    expect(p.referenciaEscolas).toMatchObject({ disponibilidade: 'lacuna', paresElegiveis: null });
    expect(p.comparavel).toBe(false);
  });

  it('não confia só em `comparavel` da API: sem despesa, o ano não é comparável', () => {
    const dto = comPonto(0, (p) => {
      p.gasto_municipal.disponibilidade = 'sem_linha';
      p.gasto_municipal.valor = null;
      p.comparavel = true;
    });
    expect(mapComparacaoGastosEscola(dto, false).pontos[0].comparavel).toBe(false);
  });

  it('ordena os exercícios e mantém um ponto por ano', () => {
    const dto = structuredClone(COMPLETA);
    const [a, b] = dto.data.pontos;
    dto.data.pontos = [b, a, structuredClone(a)];
    const m = mapComparacaoGastosEscola(dto, true);
    expect(m.pontos.map((p) => p.ano)).toEqual([2024, 2025]);
    expect(m.ficticio).toBe(true);
  });

  it('fonte financeira incompleta recebe os valores fixos do contrato', () => {
    const dto = structuredClone(COMPLETA);
    dto.data.fonte_financeira = {};
    expect(mapComparacaoGastosEscola(dto, false).fonteFinanceira).toMatchObject({
      nome: 'DCA/Siconfi',
      anexo: 'I-E',
      estagio: 'liquidada',
      recorteContabil: 'exceto_intraorcamentarias',
    });
  });
});

describe('mapErroGastosEscola (FE24)', () => {
  const http = (status: number, corpo: unknown) => new HttpErrorResponse({ status, error: corpo });

  it('404 da BE21 explica a falta de vínculo elegível', () => {
    expect(mapErroGastosEscola(http(404, amostras.erro404.corpo))).toEqual({
      codigo: 'not_found',
      mensagem: MENSAGEM_ESCOLA_SEM_VINCULO,
    });
  });

  it('422 é erro de validação', () => {
    expect(mapErroGastosEscola(http(422, amostras.erro422.corpo)).codigo).toBe('validation_error');
  });

  it('503 e falha de rede são recuperáveis, com os códigos das demais consultas', () => {
    expect(mapErroGastosEscola(http(503, { code: 'warehouse_unavailable' })).codigo).toBe(
      'warehouse_unavailable',
    );
    expect(mapErroGastosEscola(http(503, { code: 'source_data_inconsistent' })).codigo).toBe(
      'source_data_inconsistent',
    );
    expect(mapErroGastosEscola(http(0, null)).codigo).toBe('network_error');
  });
});
