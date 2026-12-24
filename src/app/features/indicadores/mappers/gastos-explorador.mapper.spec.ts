import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { MUNICIPIOS_SIE } from '../mocks/distorcao-idade-serie.mock';
import { gerarComparacaoMunicipiosFicticia } from '../mocks/gastos-explorador.mock';
import {
  ComparacaoMunicipalGastosResponseDto,
  ContaComparacaoGastosDto,
} from '../models/gastos-explorador.contrato';
import { MedidaExplorador } from '../models/gastos-explorador.models';
import {
  mapErroExplorador,
  mapExploradorGastos,
  mapSerieExplorador,
} from './gastos-explorador.mapper';

const MOCAJUBA = 1504604;
const CAMETA = 1502103;

const nome = (codigo: number) =>
  MUNICIPIOS_SIE.find((m) => m.co_municipio === codigo)?.no_municipio ?? '';

const resposta = (exercicio = 2024): ComparacaoMunicipalGastosResponseDto =>
  gerarComparacaoMunicipiosFicticia({
    co_municipio_a: MOCAJUBA,
    co_municipio_b: CAMETA,
    exercicio,
    estagio: 'liquidada',
  });

const consulta = (medida: MedidaExplorador = 'valor') => ({
  principal: MOCAJUBA,
  comparado: CAMETA,
  medida,
});

/** Resposta com as contas do principal trocadas, para os casos que o mock não produz. */
function comContas(contas: ContaComparacaoGastosDto[]): ComparacaoMunicipalGastosResponseDto {
  const base = resposta();
  const [a, b] = base.data.municipios;
  return { ...base, data: { ...base.data, municipios: [{ ...a, contas }, b] } };
}

const contaBase = (): ContaComparacaoGastosDto =>
  structuredClone(resposta().data.municipios[0].contas[1]);

describe('mapExploradorGastos (FE25, BE22)', () => {
  it('converte a tabela com os nomes, a região e os valores em número', () => {
    const m = mapExploradorGastos(resposta(), consulta(), true, nome);
    expect(m.principal).toEqual({ codigo: MOCAJUBA, nome: 'Mocajuba' });
    expect(m.comparado).toEqual({ codigo: CAMETA, nome: 'Cametá' });
    expect(m.ano).toBe(2024);
    expect(m.medida).toBe('valor');
    expect(m.ficticio).toBe(true);
    expect(m.regiao).toEqual({
      codigo: '150002',
      nome: 'Cametá',
      pares: [
        { codigo: CAMETA, nome: 'Cametá' },
        { codigo: 1504000, nome: 'Limoeiro do Ajuru' },
        { codigo: 1505205, nome: 'Oeiras do Pará' },
      ],
      totalPares: 3,
    });
    expect(m.municipiosSie).toBe(22);
    expect(m.fonte).toEqual({ nome: 'DCA/Siconfi', anexo: 'I-E', dataCarga: '2026-12-21' });
    expect(m.estagio).toBe('liquidada');
    expect(m.recorteContabil).toBe('exceto_intraorcamentarias');

    expect(m.linhas.map((l) => l.conta)).toEqual([
      '12',
      '12.361',
      '12.362',
      '12.364',
      '12.365',
      '12.366',
      '12.367',
    ]);
    const [total, fundamental] = m.linhas;
    expect(total.contaPai).toBeNull();
    expect(total.principal).toEqual({ valor: 81320923.06, disponibilidade: 'declarado' });
    expect(fundamental.contaPai).toBe('12');
    expect(fundamental.nome).toBe('Ensino Fundamental');
    expect(fundamental.principal).toEqual({ valor: 68799916.83, disponibilidade: 'declarado' });
    // Exemplo do documento da BE22: Cametá, Limoeiro do Ajuru e Oeiras do Pará.
    expect(fundamental.regional).toEqual({
      valor: 145951631.99,
      estado: 'completa',
      comDado: 3,
      possiveis: 3,
    });
    expect(fundamental.sie.comDado).toBe(22);
    expect(fundamental.sie.possiveis).toBe(22);
    // Educação Especial sem linha em Mocajuba: ausência, não zero.
    expect(m.linhas[6].principal).toEqual({ valor: null, disponibilidade: 'sem_linha' });
  });

  it('mantém a participação como percentual e a função 12 como não aplicável', () => {
    const m = mapExploradorGastos(resposta(), consulta('participacao'), true, nome);
    const [total, fundamental] = m.linhas;
    expect(total.principal).toEqual({ valor: null, disponibilidade: 'nao_aplicavel' });
    expect(total.regional.estado).toBe('nao_aplicavel');
    expect(total.sie.estado).toBe('nao_aplicavel');
    expect(fundamental.principal.valor).toBe(84.6);
    expect(fundamental.regional.valor).toBe(75.99);
    expect(m.medida).toBe('participacao');
  });

  it('respeita a ordem pedida mesmo que a resposta traga os municípios invertidos', () => {
    const base = resposta();
    const invertida = {
      ...base,
      data: { ...base.data, municipios: [...base.data.municipios].reverse() },
    };
    const m = mapExploradorGastos(invertida, consulta(), false, nome);
    expect(m.principal.codigo).toBe(MOCAJUBA);
    expect(m.linhas[1].principal.valor).toBe(68799916.83);
    expect(m.regiao.nome).toBe('Cametá');
  });

  it('nunca transforma ausência ou estado desconhecido em valor', () => {
    const declaradoSemNumero = { ...contaBase(), valor_municipal_brl: 'abc' };
    const desconhecido = {
      ...contaBase(),
      estado_fonte: 'novo_estado' as ContaComparacaoGastosDto['estado_fonte'],
    };
    const [a, b] = mapExploradorGastos(
      comContas([declaradoSemNumero, { ...desconhecido, conta: '12.362' }]),
      consulta(),
      false,
      nome,
    ).linhas;
    expect(a.principal).toEqual({ valor: null, disponibilidade: 'sem_valor' });
    expect(b.principal).toEqual({ valor: null, disponibilidade: 'sem_registro' });
  });

  it('participação indisponível por total ausente ou não positivo, sem apagar o valor', () => {
    const totalNaoPositivo: ContaComparacaoGastosDto = {
      ...contaBase(),
      participacao_municipal_percentual: null,
      estado_participacao: 'total_nao_positivo',
    };
    const porValor = mapExploradorGastos(comContas([totalNaoPositivo]), consulta(), false, nome);
    const porParticipacao = mapExploradorGastos(
      comContas([totalNaoPositivo]),
      consulta('participacao'),
      false,
      nome,
    );
    expect(porValor.linhas[0].principal.valor).toBe(68799916.83);
    expect(porParticipacao.linhas[0].principal).toEqual({
      valor: null,
      disponibilidade: 'total_nao_positivo',
    });
  });

  it('média sem valor não fica com estado de média calculada e zero continua zero', () => {
    const conta = contaBase();
    conta.referencia_regional = {
      ...conta.referencia_regional,
      media_valor_brl: null,
      disponibilidade_valor: 'completa',
    };
    conta.referencia_sie = {
      ...conta.referencia_sie,
      media_valor_brl: '0.00',
      municipios_validos_valor: 2,
      denominador_municipios: 22,
      disponibilidade_valor: 'parcial',
    };
    const [linha] = mapExploradorGastos(comContas([conta]), consulta(), false, nome).linhas;
    expect(linha.regional).toEqual({
      valor: null,
      estado: 'sem_pares_com_dados_validos',
      comDado: 0,
      possiveis: 3,
    });
    expect(linha.sie).toEqual({ valor: 0, estado: 'parcial', comDado: 2, possiveis: 22 });
  });

  it('descarta contas repetidas e sobe a subfunção sem a função 12 para o primeiro nível', () => {
    const conta = contaBase();
    const [linha, ...resto] = mapExploradorGastos(
      comContas([conta, structuredClone(conta)]),
      consulta(),
      false,
      nome,
    ).linhas;
    expect(resto).toHaveLength(0);
    expect(linha.nome).toBe('Ensino Fundamental');
    expect(linha.contaPai).toBeNull();
  });

  it('conta os pares regionais sem dado no exercício', () => {
    const conta = contaBase();
    conta.referencia_regional = {
      ...conta.referencia_regional,
      municipios_considerados_valor: [CAMETA],
      municipios_validos_valor: 1,
      denominador_municipios: 3,
    };
    const m = mapExploradorGastos(comContas([conta]), consulta(), false, nome);
    expect(m.regiao.pares).toEqual([{ codigo: CAMETA, nome: 'Cametá' }]);
    expect(m.regiao.totalPares).toBe(3);
  });
});

describe('mapSerieExplorador (FE26, BE22 por exercício)', () => {
  it('junta os exercícios em ordem crescente e descarta repetições', () => {
    const respostas = [2025, 2022, 2024, 2023, 2024].map(resposta);
    const serie = mapSerieExplorador(respostas, { ...consulta(), conta: '12.361' }, false, nome);
    expect(serie.pontos.map((p) => p.ano)).toEqual([2022, 2023, 2024, 2025]);
    expect(serie.pontos[2].principal).toEqual({ valor: 68799916.83, disponibilidade: 'declarado' });
    expect(serie.pontos[2].regional.valor).toBe(145951631.99);
    expect(serie.conta).toBe('12.361');
    expect(serie.classificacao).toBe('Ensino Fundamental');
    // Mocajuba não tem o anexo de 2025: lacuna, não zero.
    expect(serie.pontos[3].principal).toEqual({ valor: null, disponibilidade: 'anexo_sem_linhas' });
    expect(serie.regiao.pares.map((p) => p.codigo)).toEqual([CAMETA, 1504000, 1505205]);
  });

  it('conta ausente em um exercício vira sem registro', () => {
    const r2024 = resposta(2024);
    r2024.data.municipios[0].contas = r2024.data.municipios[0].contas.filter(
      (c) => c.conta !== '12.362',
    );
    const serie = mapSerieExplorador(
      [resposta(2023), r2024],
      { ...consulta(), conta: '12.362' },
      false,
      nome,
    );
    expect(serie.pontos[1].principal).toEqual({ valor: null, disponibilidade: 'sem_registro' });
    expect(serie.pontos[0].principal.disponibilidade).toBe('declarado');
  });
});

describe('mapErroExplorador', () => {
  it('usa os códigos das demais consultas de gastos', () => {
    const erro = (status: number, error: object = {}) =>
      mapErroExplorador(new HttpErrorResponse({ status, error }));
    expect(erro(404, { code: 'not_found', message: 'x' }).codigo).toBe('not_found');
    expect(erro(422, { detail: 'x' }).codigo).toBe('validation_error');
    expect(erro(503).codigo).toBe('warehouse_unavailable');
    expect(erro(0).codigo).toBe('network_error');
    expect(erro(500).codigo).toBe('internal_error');
    expect(erro(503).mensagem).toBeTruthy();
  });
});
