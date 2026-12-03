import { describe, expect, it } from 'vitest';

import { FiltrosTdiResponse } from '../../../core/api/models/filtros-tdi-response';
import { IndicadorTdi } from '../../../core/api/models/indicador-tdi';
import { SerieTemporalTdiResponse } from '../../../core/api/models/serie-temporal-tdi-response';
import { TaxaTdi } from '../../../core/api/models/taxa-tdi';
import { ConsultaComparacaoDistorcao } from '../models/distorcao-idade-serie.models';
import {
  anosDoIntervalo,
  mapComparacaoDistorcao,
  mapFiltrosDistorcaoResponseToModel,
  mapSerieTemporalDistorcaoResponseToModel,
  normalizarTaxa,
} from './distorcao-idade-serie.mapper';

const FONTE = {
  nome: 'INEP',
  url: 'https://www.gov.br/inep',
  anos_referencia: [2025, 2022],
  data_carga: null,
};
const METODOLOGIA = {
  versao: 'distorcao-idade-serie-v1-provisoria' as const,
  homologada: false,
  definicao: 'Definição',
  precisao_casas_decimais: 1,
  avisos: ['Aviso'],
};

type PontoBe17 = [ano: number, taxa: number | null, estado?: TaxaTdi['estado']];

/** Uma resposta da BE17 (uma série) para Belém, rede Municipal, localização Total. */
function respostaBe17(
  serie: IndicadorTdi,
  pontos: PontoBe17[],
  variacao: number | null,
  periodo: [number, number] = [2022, 2025],
): SerieTemporalTdiResponse {
  return {
    descricao: 'serie_temporal_distorcao_idade_serie_municipio',
    data: {
      municipio: { co_municipio: 1501402, no_municipio: 'Belém' },
      filtros: {
        ano_inicio: periodo[0],
        ano_fim: periodo[1],
        dependencia: 'Municipal',
        localizacao: 'Total',
        etapa: serie.startsWith('medio') ? 'medio' : 'fundamental',
        serie,
      },
      serie: pontos.map(([ano, taxa, estado]) => ({
        ano,
        taxa: {
          indicador: serie,
          taxa_percentual: taxa,
          estado: estado ?? (taxa === null ? 'sem_registro' : 'disponivel'),
          valor_original: taxa === null ? null : String(taxa),
          proveniencia: null,
        },
      })),
      variacao: {
        ano_inicio: periodo[0],
        ano_fim: periodo[1],
        estado: variacao === null ? 'indisponivel' : 'disponivel',
        pontos_percentuais: variacao,
      },
      fonte: FONTE,
      metodologia: METODOLOGIA,
    },
  };
}

const medioTotal = respostaBe17('medio_total', [[2022, 40]], null);
const anosFinais = respostaBe17(
  'fundamental_anos_finais',
  [
    [2025, 29.8],
    [2022, 34.1],
    [2023, null, 'nao_informado'],
    [2024, 0],
  ],
  -4.3,
);

describe('normalizarTaxa', () => {
  it('mantém 0 como taxa disponível', () => {
    expect(normalizarTaxa({ taxa_percentual: 0, estado: 'disponivel' })).toEqual({
      valor: 0,
      estado: 'disponivel',
    });
  });

  it('taxa ausente é sem registro, e nenhuma ausência vira 0', () => {
    expect(normalizarTaxa(undefined)).toEqual({ valor: null, estado: 'sem_registro' });
    expect(normalizarTaxa({ taxa_percentual: null, estado: 'nao_informado' })).toEqual({
      valor: null,
      estado: 'nao_informado',
    });
    expect(normalizarTaxa({ taxa_percentual: 12, estado: 'sem_registro' })).toEqual({
      valor: null,
      estado: 'sem_registro',
    });
  });

  it('"disponível" sem número válido vira não informado', () => {
    expect(normalizarTaxa({ taxa_percentual: null, estado: 'disponivel' })).toEqual({
      valor: null,
      estado: 'nao_informado',
    });
  });
});

describe('mapSerieTemporalDistorcaoResponseToModel (respostas da BE17)', () => {
  const desconhecido = respostaBe17('indicador_desconhecido' as IndicadorTdi, [], null);
  const modelo = mapSerieTemporalDistorcaoResponseToModel(
    [medioTotal, anosFinais, desconhecido],
    true,
  );

  it('junta uma série por resposta, na ordem do catálogo, e ignora indicadores desconhecidos', () => {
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

  it('não aproveita pontos_percentuais quando a BE17 diz que a variação é indisponível', () => {
    const inconsistente = respostaBe17(
      'fundamental_total',
      [
        [2022, null, 'nao_informado'],
        [2025, 17],
      ],
      null,
    );
    inconsistente.data.variacao.pontos_percentuais = -2.5;
    const [serie] = mapSerieTemporalDistorcaoResponseToModel([inconsistente], false).series;
    expect(serie.variacao).toMatchObject({
      pontosPercentuais: null,
      motivo: 'taxa_inicial_indisponivel',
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
    expect(modelo.fonte).toEqual({
      nome: 'INEP',
      url: 'https://www.gov.br/inep',
      anosReferencia: [2022, 2025],
      dataCarga: null,
    });
    expect(modelo.metodologia.precisaoCasasDecimais).toBe(1);
    expect(modelo.ficticio).toBe(true);
  });

  it('fonte com URL vazia fica sem link', () => {
    const semUrl = respostaBe17('medio_total', [], null);
    semUrl.data.fonte = { ...FONTE, url: '' };
    expect(mapSerieTemporalDistorcaoResponseToModel([semUrl], true).fonte.url).toBeNull();
  });

  it('aceita intervalo de dois anos inclusivos', () => {
    const curto = mapSerieTemporalDistorcaoResponseToModel(
      [
        respostaBe17(
          'fundamental_anos_finais',
          [
            [2023, null, 'nao_informado'],
            [2024, 31.2],
          ],
          null,
          [2023, 2024],
        ),
      ],
      false,
    );
    expect(curto.anos).toEqual([2023, 2024]);
    expect(curto.series[0].pontos.map((p) => p.ano)).toEqual([2023, 2024]);
    expect(curto.series[0].variacao.motivo).toBe('taxa_inicial_indisponivel');
  });

  it('sem resposta não há o que mapear', () => {
    expect(() => mapSerieTemporalDistorcaoResponseToModel([], false)).toThrow();
  });
});

describe('mapFiltrosDistorcaoResponseToModel', () => {
  // Valores repetidos, fora de ordem e fora do contrato ('Outra'), para testar a robustez.
  const dto = {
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
  } as unknown as FiltrosTdiResponse;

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
    const com = mapSerieTemporalDistorcaoResponseToModel([medioTotal, anosFinais], true);
    const sem = { ...com, series: [] };

    const comparacao = mapComparacaoDistorcao(consulta, [com, sem]);

    expect(comparacao.indicador.chave).toBe('fundamental_anos_finais');
    expect(comparacao.anos).toEqual(anosDoIntervalo(2022, 2025));
    expect(comparacao.series[0].variacao.pontosPercentuais).toBe(-4.3);
    expect(comparacao.series[1].pontos.every((p) => p.estado === 'sem_registro')).toBe(true);
    expect(comparacao.series[1].variacao.motivo).toBe('ambas_indisponiveis');
    expect(comparacao.ficticio).toBe(true);
  });
});
