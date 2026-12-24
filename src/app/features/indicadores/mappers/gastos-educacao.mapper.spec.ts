import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import {
  gerarConsultaAnualFicticia,
  gerarExerciciosFicticios,
  gerarSerieGastosFicticia,
} from '../mocks/gastos-educacao.mock';
import {
  ConsultaAnualGastosResponseDto,
  SerieGastosEducacaoResponseDto,
} from '../models/gastos-educacao.contrato';
import { CONTAS_EDUCACAO } from '../models/gastos-educacao.models';
import {
  intervaloSerieGastos,
  mapConsultaAnualGastos,
  mapErroGastos,
  mapExerciciosGastos,
  mapSerieGastos,
  serieGastosSemExercicios,
} from './gastos-educacao.mapper';

/** Exemplo sintético do contrato da BE19 (#99). */
const EXEMPLO_CONTRATO: ConsultaAnualGastosResponseDto = {
  descricao: 'consulta_anual_gastos_educacao',
  data: {
    municipio: { co_municipio: 1500107, no_municipio: 'Abaetetuba' },
    filtros: { ano: 2024 },
    fonte: { nome: 'DCA/Siconfi', anexo: 'I-E', data_carga: '2026-12-07' },
    estagio: 'liquidada',
    recorte_contabil: 'recorte_sintetico',
    unidade: 'BRL',
    total_educacao: { conta: '12', valor: '1000.00', estado: 'disponivel' },
    subfuncoes: [
      { conta: '12.361', valor: '400.00', estado: 'disponivel', participacao_percentual: 40 },
      { conta: '12.362', valor: '0.00', estado: 'disponivel', participacao_percentual: 0 },
      { conta: '12.364', valor: null, estado: 'sem_informacao', participacao_percentual: null },
    ],
  },
};

describe('gastos-educacao.mapper (FE22)', () => {
  it('mapeia o exemplo do contrato: 400 de 1.000 é 40%, zero declarado é 0 e ausência é null', () => {
    const m = mapConsultaAnualGastos(EXEMPLO_CONTRATO, false);
    expect(m.municipio).toEqual({ codigo: 1500107, nome: 'Abaetetuba' });
    expect(m.ano).toBe(2024);
    expect(m.total).toEqual({
      conta: '12',
      classificacao: 'Educação (total da função)',
      valor: 1000,
    });
    expect(m.subfuncoes).toEqual([
      { conta: '12.361', classificacao: 'Ensino Fundamental', valor: 400, participacao: 40 },
      { conta: '12.362', classificacao: 'Ensino Médio', valor: 0, participacao: 0 },
      { conta: '12.364', classificacao: 'Ensino Superior', valor: null, participacao: null },
    ]);
    expect(m.fonte).toEqual({ nome: 'DCA/Siconfi', anexo: 'I-E', dataCarga: '2026-12-07' });
    expect(m.estagio).toBe('liquidada');
    expect(m.ficticio).toBe(false);
  });

  it('não inventa participação para subfunção sem valor', () => {
    const dto = structuredClone(EXEMPLO_CONTRATO);
    dto.data.subfuncoes[2] = {
      conta: '12.364',
      valor: null,
      estado: 'sem_informacao',
      participacao_percentual: 5,
    };
    expect(mapConsultaAnualGastos(dto, false).subfuncoes[2].participacao).toBeNull();
  });

  it('ordena e remove exercícios repetidos', () => {
    const m = mapExerciciosGastos(
      { descricao: 'filtros_gastos_educacao', data: { anos: [2024, 2022, 2024, 2023] } },
      true,
    );
    expect(m).toEqual({ anos: [2022, 2023, 2024], ficticio: true });
  });

  it('usa os códigos e textos das consultas municipais', () => {
    expect(mapErroGastos(new HttpErrorResponse({ status: 404 })).mensagem).toBe(
      'Município não encontrado na fonte consultada.',
    );
    expect(
      mapErroGastos(
        new HttpErrorResponse({ status: 503, error: { code: 'warehouse_unavailable' } }),
      ).codigo,
    ).toBe('warehouse_unavailable');
  });
});

describe('gastos-educacao.mock (FE22)', () => {
  const consulta = (co: number, ano: number) =>
    mapConsultaAnualGastos(gerarConsultaAnualFicticia({ co_municipio: co, ano }), true);

  it('Mocajuba 2024 reproduz a amostra oficial conciliada no contrato, até os centavos', () => {
    const m = consulta(1504604, 2024);
    expect(m.total.valor).toBe(81_320_923.06);
    expect(m.subfuncoes.map((s) => [s.valor, s.participacao])).toEqual([
      [68_799_916.83, 84.6],
      [1_311_732.56, 1.61],
      [82_715.35, 0.1],
    ]);
  });

  it('Belém 2024 não tem Ensino Superior e mantém as demais contas', () => {
    const m = consulta(1501402, 2024);
    expect(m.total.valor).toBe(862_847_902.51);
    expect(m.subfuncoes.map((s) => s.participacao)).toEqual([58.73, 0.23, null]);
  });

  it('Acará 2022 tem total ausente: nenhuma participação é calculada', () => {
    const m = consulta(1500206, 2022);
    expect(m.total.valor).toBeNull();
    expect(m.subfuncoes[0].valor).not.toBeNull();
    expect(m.subfuncoes.every((s) => s.participacao === null)).toBe(true);
  });

  it('Abaetetuba 2023 tem Ensino Médio com zero declarado', () => {
    expect(consulta(1500107, 2023).subfuncoes[1]).toMatchObject({ valor: 0, participacao: 0 });
  });

  it('o mesmo recorte devolve sempre os mesmos valores', () => {
    expect(consulta(1502400, 2021)).toEqual(consulta(1502400, 2021));
  });

  it('simula 404 para município fora do SIE e 503 em Breves 2020', () => {
    expect(() => gerarConsultaAnualFicticia({ co_municipio: 3550308, ano: 2024 })).toThrow();
    try {
      gerarConsultaAnualFicticia({ co_municipio: 1501808, ano: 2020 });
    } catch (erro) {
      expect(mapErroGastos(erro).codigo).toBe('warehouse_unavailable');
    }
  });
});

const MOCAJUBA = 1504604;

type PontoDto = SerieGastosEducacaoResponseDto['data']['pontos'][number];

/** Formato da BE20 (#104), como no exemplo do contrato. */
const serieDto = (pontos: PontoDto[]): SerieGastosEducacaoResponseDto => ({
  descricao: 'serie_temporal_gastos_educacao',
  data: {
    municipio: { co_municipio: MOCAJUBA, no_municipio: 'Mocajuba' },
    filtros: { ano_inicio: 2022, ano_fim: 2025, conta: '12.362' },
    classificacao: { conta: '12.362', nome: 'Ensino Médio' },
    fonte: {
      nome: 'DCA/Siconfi',
      anexo: 'I-E',
      estagio: 'liquidada',
      recorte_contabil: 'exceto_intraorcamentarias',
      unidade: 'BRL',
    },
    pontos,
  },
});

const COBERTURA_22_25 = { anoInicio: 2022, anoFim: 2025 };

describe('intervaloSerieGastos (FE23)', () => {
  it('usa o catálogo do município dentro do limite 2022–2025 da BE20', () => {
    expect(intervaloSerieGastos([2019, 2020, 2022, 2023, 2024])).toEqual({
      cobertura: { anoInicio: 2022, anoFim: 2024 },
      consulta: { ano_inicio: 2022, ano_fim: 2024 },
    });
  });

  it('amplia a consulta com um único exercício, porque a BE20 exige ano_fim > ano_inicio', () => {
    expect(intervaloSerieGastos([2024])).toEqual({
      cobertura: { anoInicio: 2024, anoFim: 2024 },
      consulta: { ano_inicio: 2024, ano_fim: 2025 },
    });
    expect(intervaloSerieGastos([2025]).consulta).toEqual({ ano_inicio: 2024, ano_fim: 2025 });
  });

  it('sem exercícios no limite, não há cobertura', () => {
    expect(intervaloSerieGastos([]).cobertura).toBeNull();
    expect(intervaloSerieGastos([2019, 2020]).cobertura).toBeNull();
  });
});

describe('mapSerieGastos (FE23)', () => {
  it('ordena os anos, mantém zero declarado como 0 e cada ausência com o seu motivo', () => {
    const serie = mapSerieGastos(
      serieDto([
        { ano: 2024, valor: '1311732.56', disponibilidade: 'declarado', data_carga: '2026-12-12' },
        { ano: 2022, valor: '0.00', disponibilidade: 'declarado', data_carga: '2026-12-10' },
        { ano: 2023, valor: null, disponibilidade: 'sem_linha' },
        { ano: 2025, valor: null, disponibilidade: 'anexo_sem_linhas' },
      ]),
      false,
      COBERTURA_22_25,
    );
    expect(serie.classificacao).toBe('Ensino Médio');
    expect(serie.cobertura).toEqual(COBERTURA_22_25);
    expect(serie.estagio).toBe('liquidada');
    expect(serie.recorteContabil).toBe('exceto_intraorcamentarias');
    expect(serie.fonte.dataCarga).toBe('2026-12-12');
    expect(serie.pontos).toEqual([
      { ano: 2022, valor: 0, disponibilidade: 'declarado' },
      { ano: 2023, valor: null, disponibilidade: 'sem_linha' },
      { ano: 2024, valor: 1311732.56, disponibilidade: 'declarado' },
      { ano: 2025, valor: null, disponibilidade: 'anexo_sem_linhas' },
    ]);
  });

  it('ignora valor fora de "declarado", ano repetido e número inválido', () => {
    const serie = mapSerieGastos(
      serieDto([
        { ano: 2023, valor: '10.00', disponibilidade: 'lacuna' },
        { ano: 2023, valor: '99.00', disponibilidade: 'declarado' },
        { ano: 2024, valor: 'abc', disponibilidade: 'declarado' },
      ]),
      true,
      COBERTURA_22_25,
    );
    expect(serie.pontos).toEqual([
      { ano: 2023, valor: null, disponibilidade: 'lacuna' },
      { ano: 2024, valor: null, disponibilidade: 'sem_valor' },
    ]);
    expect(serie.ficticio).toBe(true);
  });

  it('mostra só os exercícios da cobertura; sem cobertura, a série fica vazia', () => {
    const pontos: PontoDto[] = [
      { ano: 2024, valor: '5.00', disponibilidade: 'declarado' },
      { ano: 2025, valor: null, disponibilidade: 'lacuna' },
    ];
    const unico = mapSerieGastos(serieDto(pontos), false, { anoInicio: 2024, anoFim: 2024 });
    expect(unico.pontos.map((p) => p.ano)).toEqual([2024]);
    expect(mapSerieGastos(serieDto(pontos), false, null).pontos).toEqual([]);
  });

  it('município sem exercícios vira série vazia, sem consultar a BE20', () => {
    const vazia = serieGastosSemExercicios({ codigo: 1505908, nome: 'Porto de Moz' }, '12', false);
    expect(vazia).toMatchObject({
      cobertura: null,
      pontos: [],
      classificacao: 'Educação (total da função)',
    });
  });
});

const serieFicticia = (co_municipio: number, conta: (typeof CONTAS_EDUCACAO)[number]) =>
  gerarSerieGastosFicticia({ co_municipio, conta, ano_inicio: 2022, ano_fim: 2025 }).data;

describe('gastos-educacao.mock, série temporal (FE23, contrato da BE20)', () => {
  it('Mocajuba 2023 e 2024 reproduzem a amostra da DAD13 até os centavos', () => {
    const total = serieFicticia(MOCAJUBA, '12').pontos;
    const fundamental = serieFicticia(MOCAJUBA, '12.361').pontos;
    expect(total.find((p) => p.ano === 2023)?.valor).toBe('80367001.92');
    expect(total.find((p) => p.ano === 2024)?.valor).toBe('81320923.06');
    expect(fundamental.find((p) => p.ano === 2023)?.valor).toBe('70490549.16');
    expect(fundamental.find((p) => p.ano === 2024)?.participacao_percentual).toBe(84.6);
  });

  it('coincide com a consulta anual nos exercícios do catálogo', () => {
    for (const co of [MOCAJUBA, 1500107, 1500602, 1501402]) {
      const catalogo = gerarExerciciosFicticios(co).data.anos;
      for (const conta of CONTAS_EDUCACAO) {
        const serie = serieFicticia(co, conta);
        expect(serie.pontos.map((p) => p.ano)).toEqual([2022, 2023, 2024, 2025]);
        for (const ponto of serie.pontos.filter((p) => catalogo.includes(p.ano))) {
          const anual = gerarConsultaAnualFicticia({ co_municipio: co, ano: ponto.ano }).data;
          const valor =
            conta === '12'
              ? anual.total_educacao.valor
              : anual.subfuncoes.find((s) => s.conta === conta)?.valor;
          expect(ponto.valor).toBe(valor);
        }
      }
    }
  });

  it('marca lacuna fora do catálogo, anexo vazio, conta não declarada e zero declarado', () => {
    expect(serieFicticia(1503101, '12').pontos.find((p) => p.ano === 2023)).toMatchObject({
      valor: null,
      disponibilidade: 'lacuna',
    });
    // DAD13: o Anexo I-E de 2025 de Mocajuba não tem linhas, como responde a BE20.
    expect(serieFicticia(MOCAJUBA, '12').pontos.at(-1)).toMatchObject({
      ano: 2025,
      valor: null,
      disponibilidade: 'anexo_sem_linhas',
    });
    expect(
      serieFicticia(1501402, '12.364').pontos.every((p) => p.disponibilidade !== 'declarado'),
    ).toBe(true);
    expect(serieFicticia(1500107, '12.362').pontos.find((p) => p.ano === 2023)).toMatchObject({
      valor: '0.00',
      disponibilidade: 'declarado',
    });
  });

  it('valida o intervalo como a BE20 e simula a falha de Breves', () => {
    const pedir = (ano_inicio: number, ano_fim: number) => () =>
      gerarSerieGastosFicticia({ co_municipio: MOCAJUBA, conta: '12', ano_inicio, ano_fim });
    expect(pedir(2024, 2024)).toThrow(HttpErrorResponse);
    expect(pedir(2021, 2024)).toThrow(HttpErrorResponse);
    expect(() => serieFicticia(1501808, '12')).toThrow(HttpErrorResponse);
  });
});
