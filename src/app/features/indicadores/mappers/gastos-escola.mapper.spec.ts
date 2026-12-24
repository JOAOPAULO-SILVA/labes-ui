import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import amostras from '../mocks/gastos-escola-be21.json';
import {
  EscolasElegiveisResponseDto,
  GastosEscolaResponseDto,
} from '../models/gastos-educacao.contrato';
import {
  MENSAGEM_ESCOLA_SEM_VINCULO,
  mapComparacaoGastosEscola,
  mapErroEscolasElegiveis,
  mapErroGastosEscola,
  mapEscolasElegiveis,
} from './gastos-escola.mapper';

/** Respostas reais da BE21 publicada (ver `_origem` no JSON). */
const COMPLETA = amostras.completa as GastosEscolaResponseDto;
const COM_LACUNAS = amostras.conectividadeComLacunas as GastosEscolaResponseDto;
const SEM_PARES = amostras.semPares as GastosEscolaResponseDto;
const ESCOLAS = amostras.escolasMocajuba as EscolasElegiveisResponseDto;

const MOCAJUBA = 1504604;

/** Cópia da resposta real com um ponto alterado. */
function comPonto(
  indice: number,
  alteracao: (p: GastosEscolaResponseDto['data']['pontos'][number]) => void,
  base: GastosEscolaResponseDto = COMPLETA,
): GastosEscolaResponseDto {
  const copia = structuredClone(base);
  alteracao(copia.data.pontos[indice]);
  return copia;
}

describe('gastos-escola.mapper (FE24, contrato da BE21)', () => {
  it('lê a resposta real: escola, município, região, classificação e fontes', () => {
    const m = mapComparacaoGastosEscola(COMPLETA, false);
    expect(m.escola).toEqual({ codigo: 15076865, nome: 'E M E F PADRE PEDRO HERMANS' });
    expect(m.municipio).toEqual({ codigo: MOCAJUBA, nome: 'Mocajuba' });
    expect(m.regiaoImediata).toBe('Cametá');
    expect(m.conta).toBe('12.361');
    expect(m.classificacao).toBe('Ensino Fundamental');
    expect(m.indicador).toBe('infraestrutura');
    expect(m.rotuloIndicador).toBe('Infraestrutura');
    expect([m.anoInicio, m.anoFim]).toEqual([2022, 2025]);
    expect(m.fonteFinanceira).toEqual({
      nome: 'DCA/Siconfi',
      anexo: 'I-E',
      dataCarga: '2026-12-15',
      estagio: 'liquidada',
      recorteContabil: 'exceto_intraorcamentarias',
    });
    expect(m.fonteTerritorial).toContain('IBGE');
    expect(m.fonteEscolar).toContain('Censo Escolar');
    expect(m.ficticio).toBe(false);
  });

  it('converte os decimais em texto e mantém pares, cobertura e situação', () => {
    const p2024 = mapComparacaoGastosEscola(COMPLETA, false).pontos[2];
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
      indiceEscola: 52.94,
      coberturaIndicador: { positivos: 9, validos: 17, total: 17 },
      situacaoEscola: 'disponivel',
      referenciaEscolas: {
        media: 26.27,
        unidade: '%',
        disponibilidade: 'disponivel',
        paresValidos: 45,
        paresElegiveis: 45,
      },
      comparavel: true,
    });
  });

  it('Mocajuba 2025: anexo sem linhas continua sem valor (não vira zero) e não é comparável', () => {
    const p2025 = mapComparacaoGastosEscola(COMPLETA, false).pontos[3];
    expect(p2025).toMatchObject({
      ano: 2025,
      gastoMunicipal: null,
      disponibilidadeGasto: 'anexo_sem_linhas',
      indiceEscola: 52.94,
      comparavel: false,
    });
    expect(p2025.referenciaRegional.media).toBe(111_995_761.1);
  });

  it('índice zero é zero; sem vínculo no ano não tem índice nem cobertura', () => {
    const [, p2023, p2024, p2025] = mapComparacaoGastosEscola(COM_LACUNAS, false).pontos;
    expect(p2023).toMatchObject({
      indiceEscola: 0,
      coberturaIndicador: { positivos: 0, validos: 12, total: 13 },
      situacaoEscola: 'disponivel',
      comparavel: true,
    });
    expect(p2024).toMatchObject({
      indiceEscola: null,
      coberturaIndicador: null,
      situacaoEscola: 'sem_vinculo',
      referenciaEscolas: { media: null, disponibilidade: 'lacuna', paresElegiveis: null },
      comparavel: false,
    });
    expect(p2025).toMatchObject({ indiceEscola: 8.33, comparavel: false });
  });

  it('região sem outro município do SIE (Bragança): sem média regional e sem pares', () => {
    const m = mapComparacaoGastosEscola(SEM_PARES, false);
    expect(m.regiaoImediata).toBe('Bragança');
    expect(m.classificacao).toBe('Educação (total da função)');
    expect(m.rotuloIndicador).toBe('Acessibilidade');
    for (const p of m.pontos) {
      expect(p.referenciaRegional).toMatchObject({ media: null, disponibilidade: 'sem_pares' });
      expect(p.municipiosComDados).toEqual([]);
      // Sem média regional, o par escola e gasto continua comparável.
      expect(p.comparavel).toBe(true);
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

  it('índice fora de 0 a 100 ou sem resposta válida é descartado', () => {
    const fora = comPonto(0, (p) => {
      p.indicador_escola_percentual = '120';
    });
    expect(mapComparacaoGastosEscola(fora, false).pontos[0]).toMatchObject({
      indiceEscola: null,
      situacaoEscola: 'sem_dados',
      comparavel: false,
    });
    const semValidos = comPonto(0, (p) => {
      p.cobertura_indicador = { positivos: 0, validos: 0, total: 17 };
    });
    expect(mapComparacaoGastosEscola(semValidos, false).pontos[0]).toMatchObject({
      indiceEscola: null,
      coberturaIndicador: { positivos: 0, validos: 0, total: 17 },
      situacaoEscola: 'sem_dados',
    });
  });

  it('cobertura incoerente ou ausente vira null sem perder o índice', () => {
    for (const cobertura of [
      { positivos: 10, validos: 9, total: 17 },
      { positivos: 1, validos: 18, total: 17 },
      { positivos: 1, validos: 1, total: 0 },
      { positivos: 1.5, validos: 2, total: 2 },
      null,
      undefined,
    ]) {
      const dto = comPonto(0, (p) => {
        p.cobertura_indicador = cobertura;
      });
      const p = mapComparacaoGastosEscola(dto, false).pontos[0];
      expect(p.coberturaIndicador).toBeNull();
      expect(p.indiceEscola).toBe(52.94);
    }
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
    expect(m.pontos.map((p) => p.ano)).toEqual([2022, 2023]);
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

describe('mapEscolasElegiveis (FE24)', () => {
  it('lê o seletor real: ordem alfabética, anos de vínculo e o município consultado', () => {
    expect(mapEscolasElegiveis(ESCOLAS, MOCAJUBA)).toEqual([
      {
        codigo: 15076695,
        nome: 'E M E F CAMPO ALEGRE',
        codigoMunicipio: MOCAJUBA,
        anosElegiveis: [2022, 2023, 2025],
      },
      {
        codigo: 15076865,
        nome: 'E M E F PADRE PEDRO HERMANS',
        codigoMunicipio: MOCAJUBA,
        anosElegiveis: [2022, 2023, 2024, 2025],
      },
      {
        codigo: 15226204,
        nome: 'E M E I F BELA VISTA',
        codigoMunicipio: MOCAJUBA,
        anosElegiveis: [2022, 2023, 2024, 2025],
      },
    ]);
  });

  it('uma opção por INEP, anos em ordem e sem escola que não tem ano elegível', () => {
    const dto: EscolasElegiveisResponseDto = {
      descricao: 'escolas_elegiveis',
      data: [
        { co_entidade: 2, no_entidade: 'Ápice', anos_elegiveis: [2025, 2023, 2023] },
        { co_entidade: 2, no_entidade: 'Repetida', anos_elegiveis: [2024] },
        { co_entidade: 3, no_entidade: 'Sem ano', anos_elegiveis: [] },
        { co_entidade: 4, no_entidade: '  ', anos_elegiveis: [2022] },
      ],
    };
    expect(mapEscolasElegiveis(dto, MOCAJUBA)).toEqual([
      { codigo: 2, nome: 'Ápice', codigoMunicipio: MOCAJUBA, anosElegiveis: [2023, 2025] },
      { codigo: 4, nome: 'Escola 4', codigoMunicipio: MOCAJUBA, anosElegiveis: [2022] },
    ]);
  });

  it('lista vazia é uma resposta válida', () => {
    expect(mapEscolasElegiveis({ descricao: 'escolas_elegiveis', data: [] }, MOCAJUBA)).toEqual([]);
  });
});

describe('erros da BE21 (FE24)', () => {
  const http = (status: number, corpo: unknown) => new HttpErrorResponse({ status, error: corpo });

  it('404 da comparação explica a falta de vínculo elegível', () => {
    expect(mapErroGastosEscola(http(404, amostras.erro404.corpo))).toEqual({
      codigo: 'not_found',
      mensagem: MENSAGEM_ESCOLA_SEM_VINCULO,
    });
  });

  it('404 da lista de escolas fala do município, não da escola', () => {
    const erro = mapErroEscolasElegiveis(http(404, amostras.erroMunicipioForaDoSie.corpo));
    expect(erro.codigo).toBe('not_found');
    expect(erro.mensagem).not.toBe(MENSAGEM_ESCOLA_SEM_VINCULO);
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
