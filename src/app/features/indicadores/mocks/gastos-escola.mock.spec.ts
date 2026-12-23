import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { mapComparacaoGastosEscola } from '../mappers/gastos-escola.mapper';
import {
  GastosEscolaResponseDto,
  ParametrosGastosEscola,
} from '../models/gastos-educacao.contrato';
import amostras from './gastos-escola-be21.json';
import { gerarSerieGastosFicticia } from './gastos-educacao.mock';
import { EscolaFicticiaGastos, gerarGastosEscolaFicticio } from './gastos-escola.mock';
import { paresRegionais } from './regioes-imediatas-sie.mock';

const MOCAJUBA = 1504604;
const BRAGANCA = 1501709;
const GURUPA = 1503101;
const BREVES = 1501808;

/** Códigos INEP sintéticos escolhidos pelas regras do mock (ver o cabeçalho de gastos-escola.mock). */
const ESCOLA = 15000001; // nenhuma regra especial
const PAR_LIMPO = [15000002, 15000008]; // pares com índice em todos os anos
const PAR_SEM_2024 = 15000004; // (INEP + 2024) é múltiplo de 9
const SEM_INDICE_2023 = 15000007; // múltiplo de 11
const SEM_VINCULO_2022 = 15000011; // múltiplo de 13

const REAL = amostras.completa as GastosEscolaResponseDto;

const escola = (codigo: number, codigoMunicipio = MOCAJUBA): EscolaFicticiaGastos => ({
  codigo,
  nome: `Escola ${codigo}`,
  codigoMunicipio,
});

const params = (parcial: Partial<ParametrosGastosEscola> = {}): ParametrosGastosEscola => ({
  co_entidade: ESCOLA,
  ano_inicio: 2022,
  ano_fim: 2025,
  conta: '12.361',
  indicador: 'infraestrutura',
  ...parcial,
});

const gerar = (
  parcial: Partial<ParametrosGastosEscola> = {},
  municipio = MOCAJUBA,
  rede: readonly number[] = [ESCOLA, ...PAR_LIMPO, PAR_SEM_2024],
) => {
  const p = params(parcial);
  return gerarGastosEscolaFicticio(p, escola(p.co_entidade, municipio), rede);
};

const status = (fn: () => unknown): number | null => {
  try {
    fn();
  } catch (erro) {
    return erro instanceof HttpErrorResponse ? erro.status : -1;
  }
  return null;
};

/** Chaves do objeto, ordenadas, para comparar a forma com a resposta real. */
const chaves = (obj: object) => Object.keys(obj).sort();

describe('gastos-escola.mock (FE24, formato da BE21)', () => {
  it('tem a mesma forma da resposta real da BE21, com as mesmas fontes', () => {
    const r = gerar();
    expect(r.descricao).toBe(REAL.descricao);
    expect(chaves(r.data)).toEqual(chaves(REAL.data));
    expect(chaves(r.data.filtros)).toEqual(chaves(REAL.data.filtros));
    const [ponto] = r.data.pontos;
    const [real] = REAL.data.pontos;
    expect(chaves(ponto)).toEqual(chaves(real));
    expect(chaves(ponto.referencia_regional)).toEqual(chaves(real.referencia_regional));
    expect(chaves(ponto.referencia_escolas)).toEqual(chaves(real.referencia_escolas));
    expect(chaves(ponto.gasto_municipal)).toEqual(chaves(real.gasto_municipal));
    expect(r.data.fonte_territorial).toBe(REAL.data.fonte_territorial);
    expect(r.data.fonte_escolar).toBe(REAL.data.fonte_escolar);
    expect(r.data.fonte_financeira).toEqual(REAL.data.fonte_financeira);
    expect(r.data.regiao_imediata).toBe('Cametá');
  });

  it('um ponto por exercício, com a despesa da série fictícia da FE23', () => {
    const r = gerar();
    const serie = gerarSerieGastosFicticia({
      co_municipio: MOCAJUBA,
      ano_inicio: 2022,
      ano_fim: 2025,
      conta: '12.361',
    }).data.pontos;
    expect(r.data.pontos.map((p) => p.gasto_municipal)).toEqual(serie);
    // Mocajuba 2024 é a amostra oficial da DAD13, a mesma da resposta real.
    expect(r.data.pontos[2].gasto_municipal.valor).toBe(REAL.data.pontos[0].gasto_municipal.valor);
    expect(r.data.pontos[3].gasto_municipal.disponibilidade).toBe('anexo_sem_linhas');
  });

  it('média regional: média simples dos demais municípios do SIE da região com valor', () => {
    const r = gerar();
    const pares = paresRegionais(MOCAJUBA);
    expect(pares).toEqual(REAL.data.pontos[0].municipios_com_dados);
    for (const ponto of r.data.pontos) {
      const valores = pares
        .map(
          (co) =>
            gerarSerieGastosFicticia({
              co_municipio: co,
              ano_inicio: 2022,
              ano_fim: 2025,
              conta: '12.361',
            }).data.pontos.find((p) => p.ano === ponto.gasto_municipal.ano)!,
        )
        .filter((p) => p.disponibilidade === 'declarado')
        .map((p) => Number(p.valor));
      const media = valores.reduce((a, b) => a + b, 0) / valores.length;
      expect(Number(ponto.referencia_regional.media)).toBeCloseTo(media, 1);
      expect(ponto.referencia_regional).toMatchObject({
        unidade: 'BRL',
        disponibilidade: 'disponivel',
        pares_validos: valores.length,
        pares_elegiveis: pares.length,
      });
      expect(ponto.municipios_com_dados).toHaveLength(valores.length);
    }
  });

  it('região sem outro município do SIE (Bragança): sem pares', () => {
    const r = gerar({ conta: '12' }, BRAGANCA);
    expect(r.data.regiao_imediata).toBe('Bragança');
    for (const p of r.data.pontos) {
      expect(p.referencia_regional).toMatchObject({
        media: null,
        disponibilidade: 'sem_pares',
        pares_elegiveis: 0,
      });
      expect(p.municipios_com_dados).toEqual([]);
    }
  });

  it('único par sem valor (Gurupá, par de Breves): sem pares válidos', () => {
    const r = gerar({}, GURUPA);
    for (const p of r.data.pontos) {
      expect(p.referencia_regional).toMatchObject({
        media: null,
        disponibilidade: 'sem_pares_validos',
        pares_validos: 0,
        pares_elegiveis: 1,
      });
    }
    // Gurupá só tem 2024: os demais anos ficam sem despesa e não são comparáveis.
    expect(r.data.pontos.filter((p) => p.comparavel).map((p) => p.gasto_municipal.ano)).toEqual([
      2024,
    ]);
  });

  it('índice da escola de 0 a 100 e referência sem a própria escola', () => {
    const r = gerar();
    for (const p of r.data.pontos) {
      const indice = Number(p.indicador_escola_percentual);
      expect(indice).toBeGreaterThanOrEqual(0);
      expect(indice).toBeLessThanOrEqual(100);
      expect(p.situacao_escola).toBe('disponivel');
      expect(p.referencia_escolas.pares_elegiveis).toBe(3);
    }
    const porAno = new Map(r.data.pontos.map((p) => [p.gasto_municipal.ano, p]));
    expect(porAno.get(2023)!.referencia_escolas.pares_validos).toBe(3);
    // O par 15000004 fica sem índice em 2024.
    expect(porAno.get(2024)!.referencia_escolas.pares_validos).toBe(2);
    expect(porAno.get(2024)!.comparavel).toBe(true);
    expect(porAno.get(2025)!.comparavel).toBe(false);
  });

  it('escola sem índice em 2023 continua vinculada, com a referência da rede', () => {
    const r = gerar({ co_entidade: SEM_INDICE_2023 }, MOCAJUBA, [SEM_INDICE_2023, ...PAR_LIMPO]);
    const p2023 = r.data.pontos.find((p) => p.gasto_municipal.ano === 2023)!;
    expect(p2023).toMatchObject({
      indicador_escola_percentual: null,
      situacao_escola: 'sem_dados',
      comparavel: false,
    });
    expect(p2023.referencia_escolas.disponibilidade).toBe('disponivel');
  });

  it('escola sem vínculo em 2022: sem índice e referência desconhecida (lacuna)', () => {
    const r = gerar({ co_entidade: SEM_VINCULO_2022 }, MOCAJUBA, [SEM_VINCULO_2022, ...PAR_LIMPO]);
    expect(r.data.pontos[0]).toMatchObject({
      indicador_escola_percentual: null,
      situacao_escola: 'sem_vinculo',
      referencia_escolas: { media: null, disponibilidade: 'lacuna', pares_elegiveis: null },
      comparavel: false,
    });
    expect(r.data.pontos[1].situacao_escola).toBe('disponivel');
  });

  it('escola única da rede: referência sem pares', () => {
    const r = gerar({}, MOCAJUBA, [ESCOLA]);
    expect(r.data.pontos.every((p) => p.referencia_escolas.disponibilidade === 'sem_pares')).toBe(
      true,
    );
  });

  it('é determinístico e respeita o intervalo pedido', () => {
    expect(gerar()).toEqual(gerar());
    const r = gerar({ ano_inicio: 2023, ano_fim: 2024, indicador: 'conectividade' });
    expect(r.data.pontos.map((p) => p.gasto_municipal.ano)).toEqual([2023, 2024]);
    expect(r.data.filtros).toEqual({
      co_entidade: ESCOLA,
      ano_inicio: 2023,
      ano_fim: 2024,
      conta: '12.361',
      indicador: 'conectividade',
    });
    expect(r.data.pontos[0].indicador_escola_percentual).not.toBe(
      gerar({ ano_inicio: 2023, ano_fim: 2024 }).data.pontos[0].indicador_escola_percentual,
    );
  });

  it('valida como a BE21: 422 para período, conta ou indicador inválidos', () => {
    expect(status(() => gerar({ ano_inicio: 2024, ano_fim: 2024 }))).toBe(422);
    expect(status(() => gerar({ ano_inicio: 2021 }))).toBe(422);
    expect(status(() => gerar({ ano_fim: 2026 }))).toBe(422);
    expect(status(() => gerar({ conta: '12.362' as ParametrosGastosEscola['conta'] }))).toBe(422);
    expect(
      status(() => gerar({ indicador: 'distorcao' as ParametrosGastosEscola['indicador'] })),
    ).toBe(422);
  });

  it('404 com o corpo da BE21 para escola fora do catálogo ou de município fora do SIE', () => {
    const corpo = (fn: () => unknown) => {
      try {
        fn();
      } catch (erro) {
        return (erro as HttpErrorResponse).error;
      }
      return null;
    };
    expect(corpo(() => gerarGastosEscolaFicticio(params(), undefined, []))).toEqual(
      amostras.erro404.corpo,
    );
    expect(status(() => gerarGastosEscolaFicticio(params(), escola(ESCOLA, 3550308), []))).toBe(
      404,
    );
    expect(status(() => gerarGastosEscolaFicticio(params(), escola(ESCOLA + 1), []))).toBe(404);
  });

  it('a falha do warehouse em Breves chega como 503', () => {
    expect(status(() => gerar({}, BREVES))).toBe(503);
  });

  it('passa pelo mapper sem perder anos', () => {
    const m = mapComparacaoGastosEscola(gerar(), true);
    expect(m.pontos.map((p) => p.ano)).toEqual([2022, 2023, 2024, 2025]);
    expect(m.ficticio).toBe(true);
  });
});
