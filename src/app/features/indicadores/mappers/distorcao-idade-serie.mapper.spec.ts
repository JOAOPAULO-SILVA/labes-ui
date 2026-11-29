import { describe, expect, it } from 'vitest';

import {
  FiltrosDistorcaoResponseDto,
  SerieTemporalDistorcaoResponseDto,
} from '../models/distorcao-idade-serie.api';
import { ConsultaComparacaoDistorcao } from '../models/distorcao-idade-serie.models';
import {
  anosDoIntervalo,
  mapComparacaoDistorcao,
  mapFiltrosDistorcaoResponseToModel,
  mapSerieTemporalDistorcaoResponseToModel,
  normalizarTaxa,
} from './distorcao-idade-serie.mapper';

const FONTE = { nome: 'INEP', url: null, anos_referencia: [2025, 2022], data_carga: null };
const METODOLOGIA = {
  versao: 'v1',
  homologada: false,
  definicao: 'Definição',
  precisao_casas_decimais: 1,
  avisos: ['Aviso'],
};

/** Exemplo da seção 3.4 da proposta de contrato. */
const respostaSerie = (
  parcial: Partial<SerieTemporalDistorcaoResponseDto['data']> = {},
): SerieTemporalDistorcaoResponseDto => ({
  descricao: 'analise_temporal_distorcao_idade_serie_municipio',
  data: {
    municipio: { co_municipio: 1501402, no_municipio: 'Belém' },
    filtros: {
      ano_inicio: 2022,
      ano_fim: 2025,
      dependencia: 'Municipal',
      localizacao: 'Total',
      indicadores: ['medio_total', 'fundamental_anos_finais'],
    },
    series: [
      {
        indicador: 'medio_total',
        pontos: [{ ano: 2022, taxa_percentual: 40, estado: 'disponivel' }],
        variacao: {
          ano_inicial: 2022,
          taxa_inicial: 40,
          ano_final: 2025,
          taxa_final: null,
          pontos_percentuais: null,
          situacao: 'indisponivel',
          motivo: 'taxa_final_indisponivel',
        },
      },
      {
        indicador: 'fundamental_anos_finais',
        pontos: [
          { ano: 2025, taxa_percentual: 29.8, estado: 'disponivel' },
          { ano: 2022, taxa_percentual: 34.1, estado: 'disponivel' },
          { ano: 2023, taxa_percentual: null, estado: 'nao_informado' },
          { ano: 2024, taxa_percentual: 0, estado: 'disponivel' },
        ],
        variacao: {
          ano_inicial: 2022,
          taxa_inicial: 34.1,
          ano_final: 2025,
          taxa_final: 29.8,
          pontos_percentuais: -4.3,
          situacao: 'calculada',
          motivo: null,
        },
      },
      {
        indicador: 'indicador_desconhecido',
        pontos: [],
        variacao: {
          ano_inicial: 2022,
          taxa_inicial: null,
          ano_final: 2025,
          taxa_final: null,
          pontos_percentuais: null,
          situacao: 'indisponivel',
          motivo: 'ambas_indisponiveis',
        },
      },
    ],
    fonte: FONTE,
    metodologia: METODOLOGIA,
    ...parcial,
  },
});

describe('normalizarTaxa', () => {
  it('mantém 0 como taxa disponível', () => {
    expect(normalizarTaxa({ ano: 2022, taxa_percentual: 0, estado: 'disponivel' })).toEqual({
      valor: 0,
      estado: 'disponivel',
    });
  });

  it('ponto ausente é sem registro, e nenhuma ausência vira 0', () => {
    expect(normalizarTaxa(undefined)).toEqual({ valor: null, estado: 'sem_registro' });
    expect(normalizarTaxa({ ano: 2022, taxa_percentual: null, estado: 'nao_informado' })).toEqual({
      valor: null,
      estado: 'nao_informado',
    });
    expect(normalizarTaxa({ ano: 2022, taxa_percentual: 12, estado: 'sem_registro' })).toEqual({
      valor: null,
      estado: 'sem_registro',
    });
  });

  it('"disponível" sem número válido vira não informado', () => {
    expect(normalizarTaxa({ ano: 2022, taxa_percentual: null, estado: 'disponivel' })).toEqual({
      valor: null,
      estado: 'nao_informado',
    });
  });
});

describe('mapSerieTemporalDistorcaoResponseToModel', () => {
  const modelo = mapSerieTemporalDistorcaoResponseToModel(respostaSerie(), true);

  it('ordena as séries pelo catálogo e ignora indicadores desconhecidos', () => {
    expect(modelo.series.map((s) => s.indicador.chave)).toEqual([
      'fundamental_anos_finais',
      'medio_total',
    ]);
    expect(modelo.recorte.indicadores).toEqual(['fundamental_anos_finais', 'medio_total']);
  });

  it('traz um ponto por ano do intervalo, em ordem, com os três estados', () => {
    const finais = modelo.series[0];
    expect(finais.pontos).toEqual([
      { ano: 2022, valor: 34.1, estado: 'disponivel' },
      { ano: 2023, valor: null, estado: 'nao_informado' },
      { ano: 2024, valor: 0, estado: 'disponivel' },
      { ano: 2025, valor: 29.8, estado: 'disponivel' },
    ]);
    const medio = modelo.series[1];
    expect(medio.pontos.map((p) => p.estado)).toEqual([
      'disponivel',
      'sem_registro',
      'sem_registro',
      'sem_registro',
    ]);
  });

  it('usa a variação da API e só quando os dois extremos têm taxa', () => {
    expect(modelo.series[0].variacao.pontosPercentuais).toBe(-4.3);
    expect(modelo.series[1].variacao).toMatchObject({
      pontosPercentuais: null,
      motivo: 'taxa_final_indisponivel',
    });
  });

  it('mapeia município, recorte, anos, fonte, metodologia e a marca de fictício', () => {
    expect(modelo.municipio).toEqual({ codigo: 1501402, nome: 'Belém' });
    expect(modelo.recorte).toMatchObject({
      anoInicio: 2022,
      anoFim: 2025,
      dependencia: 'Municipal',
      localizacao: 'Total',
    });
    expect(modelo.anos).toEqual([2022, 2023, 2024, 2025]);
    expect(modelo.fonte.anosReferencia).toEqual([2022, 2025]);
    expect(modelo.metodologia.precisaoCasasDecimais).toBe(1);
    expect(modelo.ficticio).toBe(true);
  });

  it('aceita intervalo de dois anos inclusivos', () => {
    const curto = mapSerieTemporalDistorcaoResponseToModel(
      respostaSerie({
        filtros: {
          ano_inicio: 2023,
          ano_fim: 2024,
          dependencia: 'Total',
          localizacao: 'Total',
          indicadores: ['fundamental_anos_finais'],
        },
      }),
      false,
    );
    expect(curto.anos).toEqual([2023, 2024]);
    expect(curto.series[0].pontos.map((p) => p.ano)).toEqual([2023, 2024]);
    expect(curto.series[0].variacao.motivo).toBe('taxa_inicial_indisponivel');
  });
});

describe('mapFiltrosDistorcaoResponseToModel', () => {
  const dto: FiltrosDistorcaoResponseDto = {
    descricao: 'filtros_distorcao_idade_serie',
    data: {
      municipios: [
        { co_municipio: 1501402, no_municipio: 'Belém' },
        { co_municipio: 1500107, no_municipio: 'Abaetetuba' },
        { co_municipio: 1501402, no_municipio: 'Belém' },
      ],
      anos: [2025, 2022, 2023, 2023],
      dependencias: ['Privada', 'Total', 'Outra'],
      localizacoes: [],
      indicadores: [
        { chave: 'medio_total', rotulo: 'x', etapa: 'medio', nivel: 'etapa', ordem: 2 },
        { chave: 'fundamental_total', rotulo: 'y', etapa: 'fundamental', nivel: 'etapa', ordem: 1 },
      ],
      fonte: FONTE,
    },
  };

  it('ordena e remove repetidos, mantém só valores conhecidos na ordem canônica', () => {
    const catalogo = mapFiltrosDistorcaoResponseToModel(dto, true);
    expect(catalogo.municipios.map((m) => m.nome)).toEqual(['Abaetetuba', 'Belém']);
    expect(catalogo.anos).toEqual([2022, 2023, 2025]);
    expect(catalogo.dependencias).toEqual(['Total', 'Privada']);
    expect(catalogo.localizacoes).toEqual(['Total', 'Urbana', 'Rural']);
    expect(catalogo.indicadores.map((i) => i.chave)).toEqual(['fundamental_total', 'medio_total']);
    expect(catalogo.ficticio).toBe(true);
  });
});

describe('mapComparacaoDistorcao', () => {
  it('monta uma série por item e completa com sem registro o que faltar', () => {
    const consulta: ConsultaComparacaoDistorcao = {
      modo: 'dependencias',
      indicador: 'fundamental_anos_finais',
      anoInicio: 2022,
      anoFim: 2025,
      itens: [
        {
          id: 'dependencia:Municipal',
          rotulo: 'Municipal',
          coMunicipio: 1501402,
          dependencia: 'Municipal',
          localizacao: 'Total',
        },
        {
          id: 'dependencia:Estadual',
          rotulo: 'Estadual',
          coMunicipio: 1501402,
          dependencia: 'Estadual',
          localizacao: 'Total',
        },
      ],
    };
    const com = mapSerieTemporalDistorcaoResponseToModel(respostaSerie(), true);
    const sem = mapSerieTemporalDistorcaoResponseToModel(respostaSerie({ series: [] }), true);

    const comparacao = mapComparacaoDistorcao(consulta, [com, sem]);

    expect(comparacao.indicador.chave).toBe('fundamental_anos_finais');
    expect(comparacao.anos).toEqual(anosDoIntervalo(2022, 2025));
    expect(comparacao.series[0].variacao.pontosPercentuais).toBe(-4.3);
    expect(comparacao.series[1].pontos.every((p) => p.estado === 'sem_registro')).toBe(true);
    expect(comparacao.series[1].variacao.motivo).toBe('ambas_indisponiveis');
    expect(comparacao.ficticio).toBe(true);
  });
});
