import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { ExploradorGastosResponseDto } from '../models/gastos-explorador.contrato';
import { DESPESAS_LIQUIDADAS_DAD15 } from './despesas-liquidadas-dad15.mock';
import { MUNICIPIOS_SIE } from './distorcao-idade-serie.mock';
import { gerarExploradorFicticio, gerarSerieExploradorFicticia } from './gastos-explorador.mock';

const ABAETETUBA = 1500107;
const ACARA = 1500206;
const ALTAMIRA = 1500602;
const BELEM = 1501402;
const BREVES = 1501808;
const CAMETA = 1502103;
const CASTANHAL = 1502400;
const IGARAPE_MIRI = 1503309;
const LIMOEIRO = 1504000;
const MOCAJUBA = 1504604;
const OEIRAS = 1505205;
const TOME_ACU = 1508001;

const linha = (r: ExploradorGastosResponseDto, conta: string) =>
  r.data.linhas.find((l) => l.conta === conta)!;

const tabela = (
  principal: number,
  comparado: number,
  ano: number,
  medida: 'valor' | 'participacao' = 'valor',
) =>
  gerarExploradorFicticio({
    co_municipio: principal,
    co_municipio_comparado: comparado,
    ano,
    medida,
  });

function erroDe(gerar: () => unknown): HttpErrorResponse {
  try {
    gerar();
  } catch (erro) {
    return erro as HttpErrorResponse;
  }
  throw new Error('A rota simulada deveria ter falhado.');
}

describe('gastos-explorador.mock (proposta da BE22)', () => {
  it('cobre os 22 municípios do SIE de 2022 a 2025, como a DAD15', () => {
    const codigos = MUNICIPIOS_SIE.map((m) => m.co_municipio).sort();
    expect(Object.keys(DESPESAS_LIQUIDADAS_DAD15).map(Number).sort()).toEqual(codigos);
    for (const co of codigos) {
      expect(Object.keys(DESPESAS_LIQUIDADAS_DAD15[co]).map(Number)).toEqual([
        2022, 2023, 2024, 2025,
      ]);
    }
  });

  it('repete a homologação da DAD15: Mocajuba em 2024, Ensino Fundamental', () => {
    const valor = linha(tabela(MOCAJUBA, CAMETA, 2024), '12.361');
    expect(valor.municipios[0]).toEqual({
      co_municipio: MOCAJUBA,
      valor: '68799916.83',
      disponibilidade: 'declarado',
    });
    expect(valor.media_regional).toEqual({
      valor: '145951631.99',
      estado: 'completa',
      municipios_considerados: [CAMETA, LIMOEIRO, OEIRAS],
      municipios_possiveis: 3,
    });

    const participacao = linha(tabela(MOCAJUBA, CAMETA, 2024, 'participacao'), '12.361');
    expect(participacao.municipios[0].valor).toBe('84.60');
    expect(participacao.media_regional.valor).toBe('75.99');
  });

  it('traz a região do principal, os dois municípios e a fonte da DCA', () => {
    const { data } = tabela(MOCAJUBA, BELEM, 2024);
    expect(data.municipio_principal).toEqual({ co_municipio: MOCAJUBA, no_municipio: 'Mocajuba' });
    expect(data.municipio_comparado).toEqual({ co_municipio: BELEM, no_municipio: 'Belém' });
    expect(data.regiao_imediata).toEqual({
      co_regiao_imediata: '150002',
      no_regiao_imediata: 'Cametá',
      pares_possiveis: [CAMETA, LIMOEIRO, OEIRAS],
    });
    expect(data.municipios_sie).toBe(22);
    expect(data.fonte).toMatchObject({ nome: 'DCA/Siconfi', anexo: 'I-E', estagio: 'liquidada' });
    expect(data.unidade).toBe('BRL');
    expect(data.linhas.map((l) => [l.conta, l.conta_pai])).toEqual([
      ['12', null],
      ['12.361', '12'],
      ['12.362', '12'],
      ['12.364', '12'],
    ]);
  });

  it('a média do SIE usa todos os municípios com valor, inclusive os dois selecionados', () => {
    const completa = linha(tabela(MOCAJUBA, CAMETA, 2024), '12').media_sie;
    expect(completa.estado).toBe('completa');
    expect(completa.municipios_considerados).toHaveLength(22);
    expect(completa.municipios_considerados).toEqual(expect.arrayContaining([MOCAJUBA, CAMETA]));

    // Em 2025, Acará e Mocajuba não têm o anexo: 20 de 22.
    const parcial = linha(tabela(CAMETA, BELEM, 2025), '12').media_sie;
    expect(parcial.estado).toBe('parcial');
    expect(parcial.municipios_considerados).toHaveLength(20);
    expect(parcial.municipios_considerados).not.toContain(ACARA);
    expect(parcial.municipios_possiveis).toBe(22);
  });

  it('a função 12 não tem participação', () => {
    const total = linha(tabela(MOCAJUBA, CAMETA, 2024, 'participacao'), '12');
    expect(total.municipios.map((m) => m.disponibilidade)).toEqual([
      'nao_aplicavel',
      'nao_aplicavel',
    ]);
    expect(total.media_regional).toMatchObject({ valor: null, estado: 'nao_aplicavel' });
    expect(total.media_sie).toMatchObject({ valor: null, estado: 'nao_aplicavel' });
  });

  it('o anexo vazio não suprime a referência regional (Acará em 2025)', () => {
    const r = tabela(ACARA, BELEM, 2025, 'participacao');
    const fundamental = linha(r, '12.361');
    expect(fundamental.municipios[0]).toEqual({
      co_municipio: ACARA,
      valor: null,
      disponibilidade: 'anexo_sem_linhas',
    });
    expect(fundamental.media_regional).toMatchObject({ valor: '61.58', estado: 'completa' });
    expect(linha(tabela(ACARA, BELEM, 2025), '12.361').media_regional.valor).toBe('245803836.19');
  });

  it('classifica a cobertura regional como a DAD15', () => {
    // Belém, 2024, Ensino Médio: só Tomé-Açu entre os quatro pares.
    expect(linha(tabela(BELEM, MOCAJUBA, 2024, 'participacao'), '12.362').media_regional).toEqual({
      valor: '8.26',
      estado: 'par_unico_baixa_cobertura',
      municipios_considerados: [TOME_ACU],
      municipios_possiveis: 4,
    });
    // Cametá, 2025: Mocajuba sem anexo, dois de três pares.
    expect(
      linha(tabela(CAMETA, BELEM, 2025, 'participacao'), '12.361').media_regional,
    ).toMatchObject({ valor: '63.83', estado: 'parcial', municipios_possiveis: 3 });
    // Altamira não tem outro município do SIE na região.
    expect(linha(tabela(ALTAMIRA, BELEM, 2024), '12').media_regional).toEqual({
      valor: null,
      estado: 'sem_pares_territoriais',
      municipios_considerados: [],
      municipios_possiveis: 0,
    });
    // Mocajuba declarou Ensino Superior em 2024; nenhum par declarou.
    const superior = linha(tabela(MOCAJUBA, CAMETA, 2024), '12.364');
    expect(superior.municipios[0].valor).toBe('82715.35');
    expect(superior.media_regional).toMatchObject({
      valor: null,
      estado: 'sem_pares_com_dados_validos',
      municipios_possiveis: 3,
    });
  });

  it('simula zero declarado em Abaetetuba, 2023, Ensino Médio', () => {
    const medio = linha(tabela(ABAETETUBA, BELEM, 2023), '12.362');
    expect(medio.municipios[0]).toEqual({
      co_municipio: ABAETETUBA,
      valor: '0.00',
      disponibilidade: 'declarado',
    });
    expect(
      linha(tabela(ABAETETUBA, BELEM, 2023, 'participacao'), '12.362').municipios[0].valor,
    ).toBe('0.00');
    // O zero entra na média: Abaetetuba é o único par de Igarapé-Miri.
    expect(linha(tabela(IGARAPE_MIRI, BELEM, 2023), '12.362').media_regional).toEqual({
      valor: '0.00',
      estado: 'par_unico_baixa_cobertura',
      municipios_considerados: [ABAETETUBA],
      municipios_possiveis: 1,
    });
  });

  it('a série traz todos os anos, com a lacuna simulada de Castanhal e o ano único de Acará', () => {
    const serie = (principal: number, conta: string) =>
      gerarSerieExploradorFicticia({
        co_municipio: principal,
        co_municipio_comparado: BELEM,
        conta,
        medida: 'valor',
        ano_inicio: 2022,
        ano_fim: 2025,
      }).data;

    const castanhal = serie(CASTANHAL, '12.362');
    expect(castanhal.classificacao).toEqual({ conta: '12.362', nome: 'Ensino Médio' });
    expect(castanhal.pontos.map((p) => p.ano)).toEqual([2022, 2023, 2024, 2025]);
    expect(castanhal.pontos.map((p) => p.municipios[0].disponibilidade)).toEqual([
      'declarado',
      'sem_linha',
      'declarado',
      'declarado',
    ]);

    const acara = serie(ACARA, '12.362');
    expect(acara.pontos.filter((p) => p.municipios[0].valor !== null).map((p) => p.ano)).toEqual([
      2022,
    ]);
    expect(acara.pontos.at(-1)?.municipios[0].disponibilidade).toBe('anexo_sem_linhas');
  });

  it('a série usa as mesmas regras da tabela em cada ano', () => {
    const serie = gerarSerieExploradorFicticia({
      co_municipio: MOCAJUBA,
      co_municipio_comparado: CAMETA,
      conta: '12.361',
      medida: 'participacao',
      ano_inicio: 2022,
      ano_fim: 2025,
    });
    const ponto2024 = serie.data.pontos.find((p) => p.ano === 2024)!;
    const tabela2024 = linha(tabela(MOCAJUBA, CAMETA, 2024, 'participacao'), '12.361');
    expect(ponto2024.municipios).toEqual(tabela2024.municipios);
    expect(ponto2024.media_regional).toEqual(tabela2024.media_regional);
    expect(ponto2024.media_sie).toEqual(tabela2024.media_sie);
    expect(serie.data.unidade).toBe('percentual');
  });

  it('responde 422, 404 e 503 como as demais rotas de gastos', () => {
    expect(erroDe(() => tabela(MOCAJUBA, MOCAJUBA, 2024)).status).toBe(422);
    expect(erroDe(() => tabela(MOCAJUBA, CAMETA, 2021)).status).toBe(422);
    const foraDoSie = erroDe(() => tabela(1500000, CAMETA, 2024));
    expect(foraDoSie.status).toBe(404);
    expect(foraDoSie.error).toEqual({
      code: 'not_found',
      message: 'Município fora do recorte do SIE.',
    });

    expect(erroDe(() => tabela(BREVES, CAMETA, 2022)).status).toBe(503);
    expect(tabela(BREVES, CAMETA, 2023).data.linhas).toHaveLength(4);

    const serie = (params: Partial<Parameters<typeof gerarSerieExploradorFicticia>[0]>) => () =>
      gerarSerieExploradorFicticia({
        co_municipio: MOCAJUBA,
        co_municipio_comparado: CAMETA,
        conta: '12.361',
        medida: 'valor',
        ano_inicio: 2022,
        ano_fim: 2025,
        ...params,
      });
    expect(erroDe(serie({ co_municipio_comparado: BREVES })).status).toBe(503);
    expect(erroDe(serie({ conta: '12.365' })).status).toBe(422);
    expect(erroDe(serie({ ano_inicio: 2024, ano_fim: 2024 })).status).toBe(422);
  });
});
