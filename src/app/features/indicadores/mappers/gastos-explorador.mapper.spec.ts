import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { MUNICIPIOS_SIE } from '../mocks/distorcao-idade-serie.mock';
import {
  gerarExploradorFicticio,
  gerarSerieExploradorFicticia,
} from '../mocks/gastos-explorador.mock';
import {
  ExploradorGastosResponseDto,
  LinhaExploradorDto,
  SerieExploradorGastosResponseDto,
} from '../models/gastos-explorador.contrato';
import {
  mapErroExplorador,
  mapExploradorGastos,
  mapSerieExplorador,
} from './gastos-explorador.mapper';

const MOCAJUBA = 1504604;
const CAMETA = 1502103;

const nome = (codigo: number) =>
  MUNICIPIOS_SIE.find((m) => m.co_municipio === codigo)?.no_municipio ?? '';

const resposta = (medida: 'valor' | 'participacao' = 'valor'): ExploradorGastosResponseDto =>
  gerarExploradorFicticio({
    co_municipio: MOCAJUBA,
    co_municipio_comparado: CAMETA,
    ano: 2024,
    medida,
  });

/** Resposta com as linhas trocadas, para os casos que o mock não produz. */
function comLinhas(linhas: LinhaExploradorDto[]): ExploradorGastosResponseDto {
  const base = resposta();
  return { ...base, data: { ...base.data, linhas } };
}

const linhaBase = (): LinhaExploradorDto => structuredClone(resposta().data.linhas[1]);

describe('mapExploradorGastos (FE25)', () => {
  it('converte a tabela com os nomes, a região e os valores em número', () => {
    const m = mapExploradorGastos(resposta(), true, nome);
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
    });
    expect(m.fonte).toEqual({ nome: 'DCA/Siconfi', anexo: 'I-E', dataCarga: '2026-12-15' });
    expect(m.estagio).toBe('liquidada');

    const fundamental = m.linhas.find((l) => l.conta === '12.361')!;
    expect(fundamental.contaPai).toBe('12');
    expect(fundamental.principal).toEqual({ valor: 68799916.83, disponibilidade: 'declarado' });
    expect(fundamental.regional).toEqual({
      valor: 145951631.99,
      estado: 'completa',
      comDado: 3,
      possiveis: 3,
    });
    expect(fundamental.sie.comDado).toBe(22);
  });

  it('mantém a participação como percentual e a função 12 como não aplicável', () => {
    const m = mapExploradorGastos(resposta('participacao'), false, nome);
    const [total, fundamental] = m.linhas;
    expect(total.principal).toEqual({ valor: null, disponibilidade: 'nao_aplicavel' });
    expect(total.regional.estado).toBe('nao_aplicavel');
    expect(fundamental.principal.valor).toBe(84.6);
    expect(fundamental.regional.valor).toBe(75.99);
  });

  it('nunca transforma ausência ou estado desconhecido em valor', () => {
    const declaradoSemNumero = linhaBase();
    declaradoSemNumero.municipios[0].valor = 'abc';
    const desconhecido = linhaBase();
    desconhecido.conta = '12.362';
    desconhecido.municipios[0].disponibilidade = 'novo_estado' as never;
    desconhecido.municipios[0].valor = '10.00';
    const semCelula = linhaBase();
    semCelula.conta = '12.364';
    semCelula.municipios = [];

    const [a, b, c] = mapExploradorGastos(
      comLinhas([declaradoSemNumero, desconhecido, semCelula]),
      false,
      nome,
    ).linhas;
    expect(a.principal).toEqual({ valor: null, disponibilidade: 'sem_valor' });
    expect(b.principal).toEqual({ valor: null, disponibilidade: 'sem_registro' });
    expect(c.principal).toEqual({ valor: null, disponibilidade: 'sem_registro' });
    expect(c.comparado).toEqual({ valor: null, disponibilidade: 'sem_registro' });
  });

  it('média sem valor não fica com estado de média calculada', () => {
    const l = linhaBase();
    l.media_regional = {
      valor: null,
      estado: 'completa',
      municipios_considerados: [CAMETA],
      municipios_possiveis: 3,
    };
    l.media_sie = {
      valor: '0',
      estado: 'parcial',
      municipios_considerados: [1, 1, 2],
      municipios_possiveis: 1,
    };
    const [linha] = mapExploradorGastos(comLinhas([l]), false, nome).linhas;
    expect(linha.regional).toEqual({
      valor: null,
      estado: 'sem_pares_com_dados_validos',
      comDado: 0,
      possiveis: 3,
    });
    // Zero é valor; municípios repetidos contam uma vez e o grupo nunca é menor que eles.
    expect(linha.sie).toEqual({ valor: 0, estado: 'parcial', comDado: 2, possiveis: 2 });
  });

  it('descarta contas repetidas e sobe a subfunção órfã para o primeiro nível', () => {
    const fundamental = linhaBase();
    const repetida = linhaBase();
    repetida.nome = 'Repetida';
    const [linha, ...resto] = mapExploradorGastos(
      comLinhas([fundamental, repetida]),
      false,
      nome,
    ).linhas;
    expect(resto).toHaveLength(0);
    expect(linha.nome).toBe('Ensino Fundamental');
    expect(linha.contaPai).toBeNull();
  });
});

describe('mapSerieExplorador (FE26)', () => {
  it('ordena os anos e descarta repetições', () => {
    const dto: SerieExploradorGastosResponseDto = gerarSerieExploradorFicticia({
      co_municipio: MOCAJUBA,
      co_municipio_comparado: CAMETA,
      conta: '12.361',
      medida: 'valor',
      ano_inicio: 2022,
      ano_fim: 2025,
    });
    const [p2022, p2023, p2024, p2025] = dto.data.pontos;
    dto.data.pontos = [p2025, p2023, p2022, p2024, { ...p2022, municipios: [] }];
    const serie = mapSerieExplorador(dto, true, nome);
    expect(serie.pontos.map((p) => p.ano)).toEqual([2022, 2023, 2024, 2025]);
    expect(serie.pontos[0].principal.disponibilidade).toBe('declarado');
    expect(serie.conta).toBe('12.361');
    expect(serie.classificacao).toBe('Ensino Fundamental');
    expect(serie.pontos[3].principal).toEqual({ valor: null, disponibilidade: 'anexo_sem_linhas' });
  });
});

describe('mapErroExplorador', () => {
  it('usa os códigos das demais consultas de gastos', () => {
    const erro = (status: number, error: unknown = null) =>
      mapErroExplorador(new HttpErrorResponse({ status, error }));
    expect(erro(404, { code: 'not_found', message: 'x' }).codigo).toBe('not_found');
    expect(erro(422, { detail: 'x' }).codigo).toBe('validation_error');
    expect(erro(503).codigo).toBe('warehouse_unavailable');
    expect(erro(0).codigo).toBe('network_error');
    expect(erro(500).codigo).toBe('internal_error');
    expect(erro(503).mensagem).toBeTruthy();
  });
});
