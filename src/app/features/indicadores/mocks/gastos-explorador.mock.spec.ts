import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import {
  ComparacaoMunicipalGastosResponseDto,
  EstagioDespesaDto,
} from '../models/gastos-explorador.contrato';
import { CONTAS_DCA_DAD16, DESPESAS_LIQUIDADAS_DAD16 } from './despesas-liquidadas-dad16.mock';
import { MUNICIPIOS_SIE } from './distorcao-idade-serie.mock';
import { gerarComparacaoMunicipiosFicticia } from './gastos-explorador.mock';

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

const comparar = (
  a: number,
  b: number,
  exercicio: number,
  estagio: EstagioDespesaDto = 'liquidada',
): ComparacaoMunicipalGastosResponseDto =>
  gerarComparacaoMunicipiosFicticia({
    co_municipio_a: a,
    co_municipio_b: b,
    exercicio,
    estagio,
  });

/** A conta do município `a` (ou do `b`, com `lado = 1`). */
const conta = (r: ComparacaoMunicipalGastosResponseDto, codigo: string, lado: 0 | 1 = 0) =>
  r.data.municipios[lado].contas.find((c) => c.conta === codigo)!;

function erroDe(gerar: () => unknown): HttpErrorResponse {
  try {
    gerar();
  } catch (erro) {
    return erro as HttpErrorResponse;
  }
  throw new Error('A rota simulada deveria ter falhado.');
}

describe('gastos-explorador.mock (formato da BE22)', () => {
  it('cobre os 22 municípios do SIE de 2022 a 2025 nas sete contas da DAD16', () => {
    const codigos = MUNICIPIOS_SIE.map((m) => m.co_municipio).sort();
    expect(Object.keys(DESPESAS_LIQUIDADAS_DAD16).map(Number).sort()).toEqual(codigos);
    for (const anos of Object.values(DESPESAS_LIQUIDADAS_DAD16)) {
      expect(Object.keys(anos).map(Number)).toEqual([2022, 2023, 2024, 2025]);
      for (const valores of Object.values(anos)) {
        if (valores !== 'anexo_sem_linhas') expect(valores).toHaveLength(CONTAS_DCA_DAD16.length);
      }
    }
  });

  it('repete o exemplo da BE22: Mocajuba em 2024, Ensino Fundamental', () => {
    const fundamental = conta(comparar(MOCAJUBA, CAMETA, 2024), '12.361');
    expect(fundamental).toMatchObject({
      classificacao: 'Ensino Fundamental',
      valor_municipal_brl: '68799916.83',
      estado_fonte: 'declarado',
      participacao_municipal_percentual: '84.60',
      estado_participacao: 'disponivel',
      diferenca_regional_valor_brl: '-77151715.16',
      diferenca_regional_pontos_percentuais: '8.61',
      comparavel_regional_valor: true,
      comparavel_regional_percentual: true,
    });
    expect(fundamental.referencia_regional).toEqual({
      media_valor_brl: '145951631.99',
      municipios_validos_valor: 3,
      denominador_municipios: 3,
      cobertura_valor_percentual: '100.00',
      municipios_considerados_valor: [CAMETA, LIMOEIRO, OEIRAS],
      disponibilidade_valor: 'completa',
      media_participacao_percentual: '75.99',
      municipios_validos_participacao: 3,
      cobertura_participacao_percentual: '100.00',
      municipios_considerados_participacao: [CAMETA, LIMOEIRO, OEIRAS],
      disponibilidade_participacao: 'completa',
    });
    expect(fundamental.referencia_sie).toMatchObject({
      municipios_validos_valor: 22,
      denominador_municipios: 22,
      disponibilidade_valor: 'completa',
    });
  });

  it('traz as sete contas dos dois municípios, a região de cada um e a fonte', () => {
    const r = comparar(MOCAJUBA, BELEM, 2024);
    expect(r.descricao).toBe('comparacao_municipal_gastos_educacao');
    expect(r.data).toMatchObject({
      exercicio: 2024,
      estagio: 'liquidada',
      recorte_contabil: 'exceto_intraorcamentarias',
      fonte: {
        nome: 'DCA/Siconfi',
        anexo: 'DCA-Anexo I-E',
        estagio: 'liquidada',
        coluna: 'Despesas Liquidadas',
        unidade: 'BRL',
      },
    });
    const [a, b] = r.data.municipios;
    expect(a.municipio).toEqual({
      co_municipio: MOCAJUBA,
      no_municipio: 'Mocajuba',
      co_regiao_imediata: '150002',
      no_regiao_imediata: 'Cametá',
    });
    expect(b.municipio.no_regiao_imediata).toBe('Belém');
    expect(a.contas.map((c) => c.conta)).toEqual([...CONTAS_DCA_DAD16]);
    expect(b.contas).toHaveLength(7);
    // Cada município tem a própria média regional: Belém compara com a região de Belém.
    expect(conta(r, '12', 1).referencia_regional.denominador_municipios).toBe(4);
    // Educação Especial sem linha em Mocajuba: a participação herda o motivo.
    expect(conta(r, '12.367')).toMatchObject({
      valor_municipal_brl: null,
      estado_fonte: 'sem_linha',
      participacao_municipal_percentual: null,
      estado_participacao: 'sem_linha',
      comparavel_regional_valor: false,
    });
  });

  it('a função 12 não tem participação', () => {
    const total = conta(comparar(MOCAJUBA, CAMETA, 2024), '12');
    expect(total).toMatchObject({
      participacao_municipal_percentual: null,
      estado_participacao: 'nao_aplicavel',
      comparavel_regional_percentual: null,
      diferenca_regional_pontos_percentuais: null,
    });
    expect(total.referencia_regional).toMatchObject({
      media_participacao_percentual: null,
      municipios_validos_participacao: null,
      municipios_considerados_participacao: null,
      disponibilidade_participacao: 'nao_aplicavel',
    });
  });

  it('a média do SIE usa todos os municípios com valor, inclusive os dois selecionados', () => {
    const sie = conta(comparar(MOCAJUBA, CAMETA, 2024), '12.362').referencia_sie;
    expect(sie.denominador_municipios).toBe(22);
    expect(sie.municipios_considerados_valor).toContain(MOCAJUBA);
    expect(sie.municipios_validos_valor).toBeLessThan(22);
    expect(sie.disponibilidade_valor).toBe('parcial');
  });

  it('o anexo vazio não suprime a referência regional (Acará em 2025)', () => {
    const fundamental = conta(comparar(ACARA, BELEM, 2025), '12.361');
    expect(fundamental).toMatchObject({
      valor_municipal_brl: null,
      estado_fonte: 'anexo_sem_linhas',
      estado_participacao: 'anexo_sem_linhas',
      url_dca: null,
    });
    expect(fundamental.referencia_regional).toMatchObject({
      media_valor_brl: '245803836.19',
      media_participacao_percentual: '61.58',
      disponibilidade_valor: 'completa',
    });
  });

  it('classifica a cobertura regional como a DAD15', () => {
    // Belém, 2024, Ensino Médio: só Tomé-Açu entre os quatro pares.
    expect(conta(comparar(BELEM, MOCAJUBA, 2024), '12.362').referencia_regional).toMatchObject({
      media_participacao_percentual: '8.26',
      municipios_considerados_participacao: [TOME_ACU],
      denominador_municipios: 4,
      cobertura_participacao_percentual: '25.00',
      disponibilidade_participacao: 'par_unico_baixa_cobertura',
    });
    // Cametá, 2025: Mocajuba sem anexo, dois de três pares.
    expect(conta(comparar(CAMETA, BELEM, 2025), '12.361').referencia_regional).toMatchObject({
      media_participacao_percentual: '63.83',
      disponibilidade_participacao: 'parcial',
      denominador_municipios: 3,
    });
    // Altamira não tem outro município do SIE na região.
    expect(conta(comparar(ALTAMIRA, BELEM, 2024), '12').referencia_regional).toMatchObject({
      media_valor_brl: null,
      municipios_validos_valor: 0,
      denominador_municipios: 0,
      cobertura_valor_percentual: null,
      disponibilidade_valor: 'sem_pares_territoriais',
    });
    // Mocajuba declarou Ensino Superior em 2024; nenhum par declarou.
    const superior = conta(comparar(MOCAJUBA, CAMETA, 2024), '12.364');
    expect(superior.valor_municipal_brl).toBe('82715.35');
    expect(superior.referencia_regional).toMatchObject({
      media_valor_brl: null,
      disponibilidade_valor: 'sem_pares_com_dados_validos',
      denominador_municipios: 3,
    });
    expect(superior.comparavel_regional_valor).toBe(false);
  });

  it('simula zero declarado em Abaetetuba, 2023, Ensino Médio', () => {
    const medio = conta(comparar(ABAETETUBA, BELEM, 2023), '12.362');
    expect(medio).toMatchObject({
      valor_municipal_brl: '0.00',
      estado_fonte: 'declarado',
      participacao_municipal_percentual: '0.00',
      estado_participacao: 'disponivel',
    });
    // O zero entra na média: Abaetetuba é o único par de Igarapé-Miri.
    expect(conta(comparar(IGARAPE_MIRI, BELEM, 2023), '12.362').referencia_regional).toMatchObject({
      media_valor_brl: '0.00',
      municipios_considerados_valor: [ABAETETUBA],
      denominador_municipios: 1,
      disponibilidade_valor: 'par_unico_baixa_cobertura',
    });
  });

  it('em cada exercício, a lacuna simulada de Castanhal e o ano único de Acará', () => {
    const anos = [2022, 2023, 2024, 2025];
    const medio = (co: number) =>
      anos.map((ano) => conta(comparar(co, BELEM, ano), '12.362').estado_fonte);
    expect(medio(CASTANHAL)).toEqual(['declarado', 'sem_linha', 'declarado', 'declarado']);
    expect(medio(ACARA)).toEqual(['declarado', 'sem_linha', 'sem_linha', 'anexo_sem_linhas']);
  });

  it('responde 422, 404 e 503 como a BE22', () => {
    expect(erroDe(() => comparar(MOCAJUBA, MOCAJUBA, 2024)).status).toBe(422);
    expect(erroDe(() => comparar(MOCAJUBA, CAMETA, 2021)).status).toBe(422);
    expect(erroDe(() => comparar(MOCAJUBA, CAMETA, 2024, 'paga')).status).toBe(422);
    const foraDoSie = erroDe(() => comparar(1500000, CAMETA, 2024));
    expect(foraDoSie.status).toBe(404);
    expect(foraDoSie.error).toEqual({
      code: 'not_found',
      message: 'Município fora do recorte do SIE.',
    });

    expect(erroDe(() => comparar(BREVES, CAMETA, 2022)).status).toBe(503);
    expect(erroDe(() => comparar(CAMETA, BREVES, 2022)).status).toBe(503);
    expect(comparar(BREVES, CAMETA, 2023).data.municipios[0].contas).toHaveLength(7);
  });
});
