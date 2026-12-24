import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { mapComparacaoGastosEscola } from '../mappers/gastos-escola.mapper';
import {
  EscolasElegiveisResponseDto,
  GastosEscolaResponseDto,
  ParametrosGastosEscola,
} from '../models/gastos-educacao.contrato';
import amostras from './gastos-escola-be21.json';
import { gerarSerieGastosFicticia } from './gastos-educacao.mock';
import {
  EscolaFicticiaGastos,
  gerarEscolasElegiveisFicticias,
  gerarGastosEscolaFicticio,
} from './gastos-escola.mock';
import { paresRegionais } from './regioes-imediatas-sie.mock';

const MOCAJUBA = 1504604;
const BRAGANCA = 1501709;
const GURUPA = 1503101;
const BREVES = 1501808;

/** Códigos INEP sintéticos escolhidos pelas regras do mock (ver o cabeçalho de gastos-escola.mock). */
const ESCOLA = 15000001; // nenhuma regra especial
const PAR_LIMPO = [15000002, 15000008]; // pares com medição em todos os anos
const PAR_SEM_2024 = 15000004; // (INEP + 2024) é múltiplo de 9
const SEM_INDICE_2023 = 15000007; // múltiplo de 11
const SEM_VINCULO_2022 = 15000011; // múltiplo de 13

/** Respostas reais da BE21 publicada: a referência de forma para o mock. */
const REAL = amostras.completa as GastosEscolaResponseDto;
const REAL_ESCOLAS = amostras.escolasMocajuba as EscolasElegiveisResponseDto;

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

const falha = (fn: () => unknown): HttpErrorResponse | null => {
  try {
    fn();
  } catch (erro) {
    return erro as HttpErrorResponse;
  }
  return null;
};
const status = (fn: () => unknown) => falha(fn)?.status ?? null;

/** Chaves do objeto, ordenadas, para comparar a forma com a resposta real. */
const chaves = (obj: object) => Object.keys(obj).sort();

describe('gastos-escola.mock, comparação (FE24, formato da BE21)', () => {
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
    expect(chaves(ponto.cobertura_indicador!)).toEqual(chaves(real.cobertura_indicador!));
    expect(r.data.fonte_territorial).toBe(REAL.data.fonte_territorial);
    expect(r.data.fonte_escolar).toBe(REAL.data.fonte_escolar);
    expect(gerar({ indicador: 'conectividade' }).data.fonte_escolar).toBe(
      amostras.conectividadeComLacunas.data.fonte_escolar,
    );
    expect(gerar({ indicador: 'acessibilidade' }).data.fonte_escolar).toBe(
      amostras.semPares.data.fonte_escolar,
    );
    expect(r.data.fonte_financeira).toEqual(REAL.data.fonte_financeira);
    expect(r.data.regiao_imediata).toBe(REAL.data.regiao_imediata);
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
    // Mocajuba 2023 e 2024 são as amostras oficiais da DAD13: coincidem com a BE21 real.
    for (const i of [1, 2]) {
      expect(r.data.pontos[i].gasto_municipal.valor).toBe(
        REAL.data.pontos[i].gasto_municipal.valor,
      );
    }
    expect(r.data.pontos[3].gasto_municipal.disponibilidade).toBe(
      REAL.data.pontos[3].gasto_municipal.disponibilidade,
    );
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
      expect(p.referencia_regional).toEqual(amostras.semPares.data.pontos[0].referencia_regional);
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

  it('indicador = 100 × positivos / válidos, com os itens previstos de cada painel', () => {
    for (const [indicador, total] of [
      ['infraestrutura', 17],
      ['acessibilidade', 10],
      ['conectividade', 13],
    ] as const) {
      for (const p of gerar({ indicador }).data.pontos) {
        const c = p.cobertura_indicador!;
        expect(c.total).toBe(total);
        expect(c.validos === total || c.validos === total - 1).toBe(true);
        expect(c.positivos).toBeLessThanOrEqual(c.validos);
        expect(Number(p.indicador_escola_percentual)).toBeCloseTo(
          (100 * c.positivos) / c.validos,
          2,
        );
      }
    }
    // Nos dados reais, os painéis têm os mesmos totais.
    expect(amostras.completa.data.pontos[0].cobertura_indicador.total).toBe(17);
    expect(amostras.semPares.data.pontos[0].cobertura_indicador.total).toBe(10);
    expect(amostras.conectividadeComLacunas.data.pontos[0].cobertura_indicador?.total).toBe(13);
  });

  it('há anos com cobertura parcial em algumas escolas', () => {
    const parciais = [ESCOLA, ...PAR_LIMPO, PAR_SEM_2024, 15000003, 15000005].flatMap((co) =>
      gerar({ co_entidade: co }, MOCAJUBA, [co]).data.pontos.filter(
        (p) => p.cobertura_indicador && p.cobertura_indicador.validos < p.cobertura_indicador.total,
      ),
    );
    expect(parciais.length).toBeGreaterThan(0);
  });

  it('referência da rede sem a própria escola e sem o par sem medição no ano', () => {
    const porAno = new Map(gerar().data.pontos.map((p) => [p.gasto_municipal.ano, p]));
    expect(porAno.get(2023)!.referencia_escolas).toMatchObject({
      pares_validos: 3,
      pares_elegiveis: 3,
    });
    // O par 15000004 fica sem medição em 2024.
    expect(porAno.get(2024)!.referencia_escolas).toMatchObject({
      pares_validos: 2,
      pares_elegiveis: 3,
    });
    expect(porAno.get(2024)!.comparavel).toBe(true);
    expect(porAno.get(2025)!.comparavel).toBe(false);
  });

  it('escola sem medição em 2023 continua vinculada, com a referência da rede', () => {
    const r = gerar({ co_entidade: SEM_INDICE_2023 }, MOCAJUBA, [SEM_INDICE_2023, ...PAR_LIMPO]);
    const p2023 = r.data.pontos.find((p) => p.gasto_municipal.ano === 2023)!;
    expect(p2023).toMatchObject({
      indicador_escola_percentual: null,
      cobertura_indicador: null,
      situacao_escola: 'sem_dados',
      comparavel: false,
    });
    expect(p2023.referencia_escolas.disponibilidade).toBe('disponivel');
  });

  it('escola sem vínculo em 2022: sem índice e referência desconhecida, como na BE21', () => {
    const r = gerar({ co_entidade: SEM_VINCULO_2022 }, MOCAJUBA, [SEM_VINCULO_2022, ...PAR_LIMPO]);
    const realSemVinculo = amostras.conectividadeComLacunas.data.pontos[2];
    const p2022 = r.data.pontos[0];
    expect(p2022.situacao_escola).toBe(realSemVinculo.situacao_escola);
    expect(p2022.indicador_escola_percentual).toBe(realSemVinculo.indicador_escola_percentual);
    expect(p2022.cobertura_indicador).toBe(realSemVinculo.cobertura_indicador);
    expect(p2022.referencia_escolas).toEqual(realSemVinculo.referencia_escolas);
    expect(p2022.comparavel).toBe(false);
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
  });

  it('valida como a BE21: 422 para período, conta ou indicador inválidos', () => {
    expect(falha(() => gerar({ ano_inicio: 2024, ano_fim: 2024 }))?.error).toEqual(
      amostras.erro422.corpo,
    );
    expect(status(() => gerar({ ano_inicio: 2021 }))).toBe(422);
    expect(status(() => gerar({ ano_fim: 2026 }))).toBe(422);
    expect(status(() => gerar({ conta: '12.362' as ParametrosGastosEscola['conta'] }))).toBe(422);
    expect(
      status(() => gerar({ indicador: 'distorcao' as ParametrosGastosEscola['indicador'] })),
    ).toBe(422);
  });

  it('404 com o corpo da BE21 para escola fora do catálogo ou de município fora do SIE', () => {
    expect(falha(() => gerarGastosEscolaFicticio(params(), undefined, []))?.error).toEqual(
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

  it('passa pelo mapper sem perder anos nem a cobertura', () => {
    const m = mapComparacaoGastosEscola(gerar(), true);
    expect(m.pontos.map((p) => p.ano)).toEqual([2022, 2023, 2024, 2025]);
    expect(m.pontos.every((p) => p.coberturaIndicador !== null)).toBe(true);
    expect(m.ficticio).toBe(true);
  });
});

describe('gastos-escola.mock, escolas elegíveis (FE24, formato da BE21)', () => {
  const CATALOGO = [
    escola(ESCOLA),
    escola(SEM_VINCULO_2022),
    escola(15000002, 1501402), // Belém
  ];
  const listar = (inicio = 2022, fim = 2025, co = MOCAJUBA) =>
    gerarEscolasElegiveisFicticias(
      { co_municipio: co, ano_inicio: inicio, ano_fim: fim },
      CATALOGO,
    );

  it('tem a forma do seletor real da BE21', () => {
    const r = listar();
    expect(r.descricao).toBe(REAL_ESCOLAS.descricao);
    expect(chaves(r.data[0])).toEqual(chaves(REAL_ESCOLAS.data[0]));
  });

  it('só as escolas do município, com os anos de vínculo no período', () => {
    expect(listar().data).toEqual([
      {
        co_entidade: ESCOLA,
        no_entidade: `Escola ${ESCOLA}`,
        anos_elegiveis: [2022, 2023, 2024, 2025],
      },
      {
        co_entidade: SEM_VINCULO_2022,
        no_entidade: `Escola ${SEM_VINCULO_2022}`,
        anos_elegiveis: [2023, 2024, 2025],
      },
    ]);
    expect(listar(2023, 2024).data.map((e) => e.anos_elegiveis)).toEqual([
      [2023, 2024],
      [2023, 2024],
    ]);
  });

  it('valida o período e o município como a BE21', () => {
    expect(falha(() => listar(2024, 2024))?.error).toEqual(amostras.erro422.corpo);
    expect(falha(() => listar(2022, 2025, 3550308))?.error).toEqual(
      amostras.erroMunicipioForaDoSie.corpo,
    );
  });
});
