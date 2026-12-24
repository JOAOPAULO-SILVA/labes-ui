import { describe, expect, it } from 'vitest';

import { mapExploradorGastos } from '../../../mappers/gastos-explorador.mapper';
import { MUNICIPIOS_SIE } from '../../../mocks/distorcao-idade-serie.mock';
import { gerarComparacaoMunicipiosFicticia } from '../../../mocks/gastos-explorador.mock';
import { ExploradorGastosModel, MedidaExplorador } from '../../../models/gastos-explorador.models';
import {
  classificacaoCasa,
  descreverCoberturaReferencia,
  descreverFonteExplorador,
  descreverGruposReferencia,
  formatarValorExplorador,
  legendaTabelaExplorador,
  listarItens,
  montarAvisosExplorador,
  montarLinhasExplorador,
  motivoAusencia,
  normalizarBusca,
} from './explorador-gastos';

const ABAETETUBA = 1500107;
const ACARA = 1500206;
const ALTAMIRA = 1500602;
const BELEM = 1501402;
const CAMETA = 1502103;
const MOCAJUBA = 1504604;

const nome = (codigo: number) =>
  MUNICIPIOS_SIE.find((m) => m.co_municipio === codigo)?.no_municipio ?? '';

const explorador = (
  principal: number,
  comparado: number,
  ano: number,
  medida: MedidaExplorador = 'valor',
): ExploradorGastosModel =>
  mapExploradorGastos(
    gerarComparacaoMunicipiosFicticia({
      co_municipio_a: principal,
      co_municipio_b: comparado,
      exercicio: ano,
      estagio: 'liquidada',
    }),
    { principal, comparado, medida },
    true,
    nome,
  );

const SEM_FILTRO = { busca: '', recolhidas: new Set<string>() };

describe('explorador-gastos (FE25)', () => {
  it('formata reais e percentuais com duas casas', () => {
    expect(formatarValorExplorador(81320923.06, 'valor')).toBe('R$ 81.320.923,06');
    expect(formatarValorExplorador(0, 'valor')).toBe('R$ 0,00');
    expect(formatarValorExplorador(75.99, 'participacao')).toBe('75,99%');
  });

  it('descreve a cobertura de cada média', () => {
    const media = (estado: string, comDado: number, possiveis: number) =>
      descreverCoberturaReferencia({ valor: 1, estado: estado as never, comDado, possiveis });
    expect(media('completa', 3, 3)).toBe('3 de 3 municípios com dado');
    expect(media('parcial', 20, 22)).toBe('20 de 22 municípios com dado');
    expect(media('par_unico_baixa_cobertura', 1, 1)).toBe(
      '1 de 1 município com dado · baixa cobertura',
    );
    expect(media('sem_pares_territoriais', 0, 0)).toBe('Sem outros municípios do SIE na região');
    expect(media('sem_pares_com_dados_validos', 0, 3)).toBe('Nenhum dos 3 municípios com dado');
    expect(media('sem_pares_com_dados_validos', 0, 1)).toBe(
      'O único município do grupo não tem dado',
    );
    expect(media('nao_aplicavel', 0, 3)).toBe('Base das participações');
  });

  it('explica cada ausência e não chama valor declarado de ausência', () => {
    expect(motivoAusencia('declarado')).toBeNull();
    expect(motivoAusencia('sem_linha')).toBe('Conta não declarada no exercício');
    expect(motivoAusencia('anexo_sem_linhas')).toBe('Anexo I-E sem dados no exercício');
    expect(motivoAusencia('total_ausente')).toContain('sem participação');
  });

  it('busca por nome ou código, sem diferenciar acentos e maiúsculas', () => {
    const conta = (c: string, n: string) => ({ conta: c, nome: n });
    expect(normalizarBusca('  Ensino   MÉDIO ')).toBe('ensino medio');
    expect(classificacaoCasa(conta('12.361', 'Ensino Fundamental'), '361')).toBe(true);
    expect(classificacaoCasa(conta('12.362', 'Ensino Médio'), 'medio')).toBe(true);
    expect(classificacaoCasa(conta('12.364', 'Ensino Superior'), 'ENSINO SUPERIOR')).toBe(true);
    expect(classificacaoCasa(conta('12.364', 'Ensino Superior'), '12.364 ensino')).toBe(true);
    expect(classificacaoCasa(conta('12.361', 'Ensino Fundamental'), 'superior')).toBe(false);
    expect(classificacaoCasa(conta('12', 'Educação'), '')).toBe(true);
  });

  it('lista a função 12 expandida, seguida das subfunções', () => {
    const linhas = montarLinhasExplorador(explorador(MOCAJUBA, CAMETA, 2024), SEM_FILTRO);
    expect(linhas.map((l) => [l.conta, l.nivel, l.oculta])).toEqual([
      ['12', 0, false],
      ['12.361', 1, false],
      ['12.362', 1, false],
      ['12.364', 1, false],
      ['12.365', 1, false],
      ['12.366', 1, false],
      ['12.367', 1, false],
    ]);
    expect(linhas[0]).toMatchObject({ alternavel: true, expandida: true, codigo: 'Função 12' });
    expect(linhas[0].idsFilhas).toBe(
      'explorador-linha-12-361 explorador-linha-12-362 explorador-linha-12-364 explorador-linha-12-365 explorador-linha-12-366 explorador-linha-12-367',
    );
    expect(linhas[1].codigo).toBe('Subfunção 12.361');
  });

  it('recolher a função oculta as subfunções sem tirá-las do DOM', () => {
    const linhas = montarLinhasExplorador(explorador(MOCAJUBA, CAMETA, 2024), {
      busca: '',
      recolhidas: new Set(['12']),
    });
    expect(linhas[0].expandida).toBe(false);
    expect(linhas.slice(1).every((l) => l.oculta)).toBe(true);
  });

  it('com busca, mostra só as contas que casam e a agregadora como contexto', () => {
    const e = explorador(MOCAJUBA, CAMETA, 2024);
    const medio = montarLinhasExplorador(e, { busca: 'médio', recolhidas: new Set(['12']) });
    expect(medio.map((l) => [l.conta, l.oculta])).toEqual([
      ['12', false],
      ['12.362', false],
    ]);
    expect(medio[0].alternavel).toBe(false);
    // "Educação" casa com a função e com Infantil, Jovens e Adultos e Especial.
    expect(
      montarLinhasExplorador(e, { busca: 'educação', recolhidas: new Set() }).map((l) => l.conta),
    ).toEqual(['12', '12.365', '12.366', '12.367']);
    expect(montarLinhasExplorador(e, { busca: 'xyz', recolhidas: new Set() })).toEqual([]);
  });

  it('as barras comparam os quatro valores da linha e a ausência fica sem barra', () => {
    const [total, , , superior] = montarLinhasExplorador(
      explorador(MOCAJUBA, BELEM, 2024),
      SEM_FILTRO,
    );
    // Belém tem a maior despesa total da linha.
    expect(total.celulas.map((c) => c.rotulo)).toEqual([
      'Mocajuba',
      'Belém',
      'Média regional',
      'Média do SIE',
    ]);
    expect(total.celulas[1].barra).toBe(100);
    expect(total.celulas[0].barra).toBeGreaterThan(0);
    expect(total.celulas[0].barra).toBeLessThan(15);
    // Belém não declara Ensino Superior; os pares de Mocajuba também não.
    expect(superior.celulas[1]).toMatchObject({
      texto: 'Sem informação',
      observacao: 'Conta não declarada no exercício',
      ausente: true,
      barra: null,
    });
    expect(superior.celulas[2]).toMatchObject({
      texto: 'Sem referência',
      observacao: 'Nenhum dos 3 municípios com dado',
      ausente: true,
    });
  });

  it('zero declarado é valor, com barra vazia e a observação "Zero declarado"', () => {
    const linhas = montarLinhasExplorador(
      explorador(ABAETETUBA, BELEM, 2023, 'participacao'),
      SEM_FILTRO,
    );
    const medio = linhas.find((l) => l.conta === '12.362')!;
    expect(medio.celulas[0]).toMatchObject({
      texto: '0,00%',
      observacao: 'Zero declarado',
      ausente: false,
      barra: 0,
    });
  });

  it('na participação, a função 12 aparece como base, sem valor', () => {
    const [total, fundamental] = montarLinhasExplorador(
      explorador(MOCAJUBA, CAMETA, 2024, 'participacao'),
      SEM_FILTRO,
    );
    expect(total.celulas.map((c) => c.texto)).toEqual([
      'Não se aplica',
      'Não se aplica',
      'Não se aplica',
      'Não se aplica',
    ]);
    expect(total.celulas[0].observacao).toBe('Base das participações');
    expect(fundamental.celulas[0].texto).toBe('84,60%');
    expect(fundamental.celulas[2]).toMatchObject({
      texto: '75,99%',
      observacao: '3 de 3 municípios com dado',
    });
  });

  it('identifica exercício, medida, fonte e os grupos das médias', () => {
    const e = explorador(MOCAJUBA, CAMETA, 2024);
    expect(legendaTabelaExplorador(e)).toBe(
      'Exercício 2024 · Reais nominais (R$) · Mocajuba × Cametá',
    );
    expect(descreverFonteExplorador(e)).toBe(
      'Fonte: DCA/Siconfi, Anexo I-E · Exercício 2024 · Despesas liquidadas · Valores em reais nominais (R$) · Carga de 21/12/2026',
    );
    expect(descreverGruposReferencia(e)).toEqual([
      'Média regional: demais municípios do SIE na região imediata de Cametá (Cametá, Limoeiro do Ajuru e Oeiras do Pará), sem Mocajuba.',
      'Média do SIE: os 22 municípios do SIE com informação no exercício, inclusive os dois selecionados.',
    ]);
    expect(descreverGruposReferencia(explorador(ALTAMIRA, CAMETA, 2024))[0]).toBe(
      'Altamira não tem outros municípios do SIE na região imediata de Altamira: não há média regional.',
    );
    expect(listarItens(['A'])).toBe('A');
    expect(listarItens(['A', 'B'])).toBe('A e B');
  });

  it('avisa do município sem dados no exercício e da região sem pares', () => {
    const acara = montarAvisosExplorador(explorador(ACARA, BELEM, 2025));
    expect(acara[0]).toBe('Acará não tem informação em 2025 (anexo I-E sem dados no exercício).');
    expect(acara.at(-1)).toContain('cobertura parcial');

    const altamira = montarAvisosExplorador(explorador(ALTAMIRA, BELEM, 2024));
    expect(altamira).toContain(
      'Altamira é o único município do SIE na região imediata de Altamira: a média regional fica indisponível.',
    );
  });
});
