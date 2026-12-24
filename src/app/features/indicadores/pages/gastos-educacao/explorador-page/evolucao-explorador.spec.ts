import { describe, expect, it } from 'vitest';

import { CORES } from '../../../mappers/comparacao-grafico.mapper';
import { mapSerieExplorador } from '../../../mappers/gastos-explorador.mapper';
import { MUNICIPIOS_SIE } from '../../../mocks/distorcao-idade-serie.mock';
import { gerarComparacaoMunicipiosFicticia } from '../../../mocks/gastos-explorador.mock';
import { MedidaExplorador, SerieExploradorModel } from '../../../models/gastos-explorador.models';
import {
  COR_COMPARADO,
  TEXTOS_EVOLUCAO_EXPLORADOR,
  evolucaoNaoSeAplica,
  montarAvisosEvolucaoExplorador,
  montarFiguraEvolucaoExplorador,
  montarLinhasEvolucaoExplorador,
  nomeReferencia,
} from './evolucao-explorador';
import { TEXTOS_EXPLORADOR_GASTOS } from './explorador-gastos';

const ABAETETUBA = 1500107;
const CAMETA = 1502103;
const CASTANHAL = 1502400;
const MOCAJUBA = 1504604;

const nome = (codigo: number) =>
  MUNICIPIOS_SIE.find((m) => m.co_municipio === codigo)?.no_municipio ?? '';

/** A série que a facade entregaria, já mapeada, de 2022 a 2025. */
const serie = (
  principal: number,
  comparado: number,
  conta: string,
  medida: MedidaExplorador = 'valor',
): SerieExploradorModel =>
  mapSerieExplorador(
    [2022, 2023, 2024, 2025].map((exercicio) =>
      gerarComparacaoMunicipiosFicticia({
        co_municipio_a: principal,
        co_municipio_b: comparado,
        exercicio,
        estagio: 'liquidada',
      }),
    ),
    { principal, comparado, medida, conta },
    false,
    nome,
  );

type Traco = {
  name: string;
  x: number[];
  y: (number | null)[];
  connectgaps: boolean;
  cliponaxis: boolean;
  line: { color: string; dash: string };
  marker: { symbol: string };
  customdata: string[];
};
const tracos = (s: SerieExploradorModel, ref: 'regional' | 'sie' = 'regional', ano = 2024) =>
  montarFiguraEvolucaoExplorador(s, ref, ano)!.data as unknown as Traco[];
const layout = (s: SerieExploradorModel, ano: number | null = 2024) =>
  montarFiguraEvolucaoExplorador(s, 'regional', ano)!.layout as Record<string, unknown> & {
    yaxis: { title: { text: string }; ticksuffix: string; range: number[] };
    shapes?: { x0: number }[];
    annotations?: { text: string }[];
  };

describe('nomeReferencia', () => {
  it('a média regional leva o nome da região do principal; a do SIE, não', () => {
    const s = serie(MOCAJUBA, CAMETA, '12.361');
    expect(nomeReferencia(s, 'regional')).toBe('Média regional (região de Cametá)');
    expect(nomeReferencia(s, 'sie')).toBe('Média do SIE');
  });
});

describe('montarFiguraEvolucaoExplorador', () => {
  it('três linhas alinhadas pelos mesmos anos, com cor, traço e marcador próprios', () => {
    const d = tracos(serie(MOCAJUBA, CAMETA, '12.361'));
    expect(d.map((t) => t.name)).toEqual([
      'Mocajuba',
      'Cametá',
      'Média regional (região de Cametá)',
    ]);
    for (const t of d) {
      expect(t.x).toEqual([2022, 2023, 2024, 2025]);
      expect(t.connectgaps).toBe(false);
    }
    expect(d.map((t) => t.line.color)).toEqual([CORES.escola, COR_COMPARADO, CORES.municipio]);
    expect(new Set(d.map((t) => t.line.dash)).size).toBe(3);
    expect(new Set(d.map((t) => t.marker.symbol)).size).toBe(3);
  });

  it('em reais, divide pela escala do eixo; a ausência vira null e interrompe a linha', () => {
    const s = serie(MOCAJUBA, CAMETA, '12.361');
    const [mocajuba, , regional] = tracos(s);
    expect(layout(s).yaxis.title.text).toBe('R$ milhões (nominais)');
    // Mocajuba 2024 (DAD15): R$ 68.799.916,83; média regional R$ 145.951.631,99.
    expect(mocajuba.y[2]).toBeCloseTo(68.79991683, 8);
    expect(regional.y[2]).toBeCloseTo(145.95163199, 8);
    // 2025: Anexo I-E sem linhas para Mocajuba.
    expect(mocajuba.y[3]).toBeNull();
  });

  it('o ponto mostra valor, unidade e a cobertura da média', () => {
    const [mocajuba, , regional] = tracos(serie(MOCAJUBA, CAMETA, '12.361'));
    expect(mocajuba.customdata[2]).toBe(
      '<b>2024</b> · Ensino Fundamental · R$ nominais<br>Mocajuba: R$ 68.799.916,83',
    );
    expect(mocajuba.customdata[3]).toContain(
      'Mocajuba: Sem informação (Anexo I-E sem dados no exercício)',
    );
    expect(regional.customdata[2]).toContain('R$ 145.951.631,99<br>3 de 3 municípios com dado');
  });

  it('a referência do SIE troca a terceira linha e mostra a cobertura parcial', () => {
    const sie = tracos(serie(MOCAJUBA, CAMETA, '12.361'), 'sie')[2];
    expect(sie.name).toBe('Média do SIE');
    expect(sie.customdata[3]).toContain('20 de 22 municípios com dado');
  });

  it('em participação, usa o eixo em % sem conversão (Mocajuba 2024: 84,60%)', () => {
    const s = serie(MOCAJUBA, CAMETA, '12.361', 'participacao');
    const [mocajuba, , regional] = tracos(s);
    expect(mocajuba.y[2]).toBe(84.6);
    expect(regional.y[2]).toBe(75.99);
    expect(layout(s).yaxis).toMatchObject({ title: { text: '% do total da função 12' } });
    expect(layout(s).yaxis.ticksuffix).toBe('%');
    expect(mocajuba.customdata[2]).toContain('% do total da função 12');
  });

  it('zero declarado é plotado como zero, não como ausência', () => {
    // Abaetetuba 2023, Ensino Médio: zero declarado; Castanhal 2023: conta não declarada.
    const [abaetetuba, castanhal] = tracos(serie(ABAETETUBA, CASTANHAL, '12.362'));
    expect(abaetetuba.y[1]).toBe(0);
    expect(castanhal.y[1]).toBeNull();
    // O marcador do zero fica inteiro sobre o eixo.
    expect(abaetetuba.cliponaxis).toBe(false);
  });

  it('marca o ano da tabela só quando ele está na série', () => {
    const s = serie(MOCAJUBA, CAMETA, '12.361');
    expect(layout(s).shapes?.[0].x0).toBe(2024);
    expect(layout(s).annotations?.[0].text).toBe('Ano da tabela');
    expect(layout(s, null).shapes).toBeUndefined();
    expect(layout(s, 2019).annotations).toBeUndefined();
  });

  it('sem nenhum valor (função 12 em participação), não há figura', () => {
    const s = serie(MOCAJUBA, CAMETA, '12', 'participacao');
    expect(montarFiguraEvolucaoExplorador(s, 'regional', 2024)).toBeNull();
    expect(evolucaoNaoSeAplica(s)).toBe(true);
    expect(evolucaoNaoSeAplica(serie(MOCAJUBA, CAMETA, '12'))).toBe(false);
  });
});

describe('montarLinhasEvolucaoExplorador', () => {
  it('um exercício por linha, com a referência escolhida e o ano da tabela', () => {
    const linhas = montarLinhasEvolucaoExplorador(
      serie(MOCAJUBA, CAMETA, '12.361'),
      'regional',
      2024,
    );
    expect(linhas.map((l) => l.ano)).toEqual([2022, 2023, 2024, 2025]);
    expect(linhas.filter((l) => l.anoTabela).map((l) => l.ano)).toEqual([2024]);
    expect(linhas[2].celulas).toEqual([
      { rotulo: 'Mocajuba', texto: 'R$ 68.799.916,83', observacao: null, ausente: false },
      { rotulo: 'Cametá', texto: 'R$ 304.792.294,84', observacao: null, ausente: false },
      {
        rotulo: 'Média regional (região de Cametá)',
        texto: 'R$ 145.951.631,99',
        observacao: '3 de 3 municípios com dado',
        ausente: false,
      },
    ]);
    expect(linhas[3].celulas[0]).toEqual({
      rotulo: 'Mocajuba',
      texto: 'Sem informação',
      observacao: 'Anexo I-E sem dados no exercício',
      ausente: true,
    });
  });

  it('distingue zero declarado, sem referência e não se aplica', () => {
    const t = TEXTOS_EXPLORADOR_GASTOS;
    const medio = montarLinhasEvolucaoExplorador(
      serie(ABAETETUBA, CASTANHAL, '12.362'),
      'regional',
      2023,
    );
    expect(medio[1].celulas[0]).toMatchObject({ texto: 'R$ 0,00', observacao: t.zeroDeclarado });
    expect(medio[1].celulas[2]).toMatchObject({ texto: t.semReferencia, ausente: true });

    const base = montarLinhasEvolucaoExplorador(
      serie(MOCAJUBA, CAMETA, '12', 'participacao'),
      'sie',
      2024,
    );
    expect(base[0].celulas.map((c) => c.texto)).toEqual([
      t.naoSeAplica,
      t.naoSeAplica,
      t.naoSeAplica,
    ]);
    expect(base[0].celulas[2].rotulo).toBe('Média do SIE');
  });
});

describe('montarAvisosEvolucaoExplorador', () => {
  const t = TEXTOS_EVOLUCAO_EXPLORADOR;

  it('avisa do ano sem valor no fim da linha, como a FE23', () => {
    expect(montarAvisosEvolucaoExplorador(serie(MOCAJUBA, CAMETA, '12.361'), 'regional')).toEqual([
      'Mocajuba: sem informação de Ensino Fundamental em 2025.',
    ]);
  });

  it('exercício único, lacuna interna, série vazia e cobertura parcial', () => {
    expect(
      montarAvisosEvolucaoExplorador(serie(ABAETETUBA, CASTANHAL, '12.362'), 'regional'),
    ).toEqual([
      'Abaetetuba tem valor só em 2023: a comparação ao longo do tempo fica limitada.',
      'Castanhal: sem informação em 2023. A linha é interrompida nesse ano, que não equivale a zero.',
      'Média regional (região de Abaetetuba) não tem informação de Ensino Médio de 2022 a 2025.',
      TEXTOS_EXPLORADOR_GASTOS.coberturaParcial,
    ]);
  });

  it('várias lacunas no meio da linha são listadas juntas', () => {
    const s = serie(MOCAJUBA, CAMETA, '12.361');
    const vazio = { valor: null, disponibilidade: 'sem_linha' } as const;
    const comLacunas: SerieExploradorModel = {
      ...s,
      pontos: s.pontos.map((p) =>
        p.ano === 2023 || p.ano === 2024 ? { ...p, comparado: vazio } : p,
      ),
    };
    expect(montarAvisosEvolucaoExplorador(comLacunas, 'sie')).toContain(
      t.lacunas('Cametá', [2023, 2024]),
    );
    expect(t.lacunas('Cametá', [2023, 2024])).toBe(
      'Cametá: sem informação em 2023 e 2024. A linha é interrompida nesses anos, que não equivalem a zero.',
    );
  });

  it('a função 12 em participação não gera avisos de lacuna', () => {
    expect(
      montarAvisosEvolucaoExplorador(serie(MOCAJUBA, CAMETA, '12', 'participacao'), 'sie'),
    ).toEqual([]);
  });
});
