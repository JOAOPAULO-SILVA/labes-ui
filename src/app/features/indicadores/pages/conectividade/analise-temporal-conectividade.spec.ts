import { describe, expect, it } from 'vitest';

import {
  mapComparacaoConectividadeResponse,
  mapMunicipioConectividadeResponse,
} from '../../mappers/conectividade-temporal.mapper';
import amostraEscola from '../../mocks/amostra-be24-conectividade-escola.json';
import amostraMunicipio from '../../mocks/amostra-be24-conectividade-municipio.json';
import {
  ComparacaoConectividadeResponseDto,
  MunicipioConectividadeTemporalResponseDto,
} from '../../models/conectividade-temporal.contrato';
import {
  AgregadoMetricaConectividadeModel,
  ValorEscolaConectividadeModel,
} from '../../models/conectividade-temporal.models';
import {
  descreverSituacaoEscola,
  formatarAgregado,
  formatarCobertura,
  formatarDiferenca,
  formatarValorEscola,
  montarCartaoAnoConectividade,
  montarFiguraEscolaConectividade,
  montarFiguraMunicipioConectividade,
  montarLinhasEscola,
  montarLinhasMunicipio,
  montarResumoEscolaConectividade,
  pibidDaOpcao,
  temDadosMunicipio,
} from './analise-temporal-conectividade';

const MUNICIPIO = mapMunicipioConectividadeResponse(
  amostraMunicipio as MunicipioConectividadeTemporalResponseDto,
);
const ESCOLA = mapComparacaoConectividadeResponse(
  amostraEscola as ComparacaoConectividadeResponseDto,
);
const ULTIMO = MUNICIPIO.serie[2];

const valor = (parcial: Partial<ValorEscolaConectividadeModel>): ValorEscolaConectividadeModel => ({
  tipo: 'quantidade',
  valor: 3,
  informacaoDisponivel: true,
  descricao: null,
  extremo: false,
  ...parcial,
});

describe('formatação por tipo de métrica', () => {
  it('presença em % de escolas, quantidade em equipamentos e categoria pela mais comum', () => {
    expect(formatarAgregado(ULTIMO.metricas['in_internet'])).toBe(
      '70,59% das escolas (156 de 221)',
    );
    expect(formatarAgregado(ULTIMO.metricas['qt_desktop_aluno'])).toBe(
      'Média de 0,95 equipamento por escola (total de 210)',
    );
    expect(formatarAgregado(ULTIMO.metricas['tp_rede_local'])).toBe(
      'Mais comum: Rede local wireless (63,77%)',
    );
    expect(formatarCobertura(ULTIMO.metricas['in_internet'])).toBe('97,79% (221 de 226 escolas)');
  });

  it('nunca transforma ausência em zero', () => {
    const vazio = { ...ULTIMO.metricas['in_internet'], validas: 0, percentual: null };
    expect(formatarAgregado(vazio)).toBe('Sem dados');
    expect(formatarAgregado(undefined)).toBe('Sem dados');
    expect(formatarCobertura({ ...vazio, elegiveis: 0 })).toBe('Nenhuma escola elegível');
    expect(formatarValorEscola(valor({ valor: null }))).toBe('Sem dados');
    expect(formatarValorEscola(valor({ tipo: 'presenca', valor: 0 }))).toBe('Não');
    expect(formatarValorEscola(valor({ valor: 0 }))).toBe('0 equipamentos');
  });

  it('valor extremo (88888) aparece como tal e fica fora da diferença', () => {
    const extremo = valor({ valor: 88888, extremo: true });
    const ref = ESCOLA.serie[2].referencia!['qt_desktop_aluno'];
    expect(formatarValorEscola(extremo)).toBe('Valor extremo (88888)');
    expect(formatarDiferenca(extremo, ref)).toBe('Não calculada (valor extremo)');
    const agregado: AgregadoMetricaConectividadeModel = { ...ref, escolasComValorExtremo: 2 };
    expect(montarLinhasMunicipio({ ...ULTIMO, metricas: { q: agregado } }, ['q'])[0].detalhe).toBe(
      '2 escolas com valor extremo (88888), fora da soma e da média',
    );
  });

  it('diferença em p.p. na presença e em equipamentos na quantidade', () => {
    const p = ESCOLA.serie[2];
    expect(formatarDiferenca(p.escola['in_internet'], p.referencia!['in_internet'])).toBe(
      '+32,83 p.p.',
    );
    expect(formatarDiferenca(p.escola['qt_desktop_aluno'], p.referencia!['qt_desktop_aluno'])).toBe(
      '+0,43 em relação à média',
    );
    expect(formatarDiferenca(p.escola['tp_rede_local'], p.referencia!['tp_rede_local'])).toBe(
      'Diferente da categoria mais comum',
    );
  });

  it('PIBID: vazio é com e sem; "com" e "sem" viram true e false', () => {
    expect(pibidDaOpcao(null)).toBeNull();
    expect(pibidDaOpcao('com')).toBe(true);
    expect(pibidDaOpcao('sem')).toBe(false);
  });
});

describe('gráficos', () => {
  it('presença: linha de 0% a 100% com um ponto por ano', () => {
    const f = montarFiguraMunicipioConectividade(MUNICIPIO.serie, 'in_internet');
    expect(f.data).toHaveLength(1);
    expect(f.data[0]['y']).toEqual([59.01, 49.08, 70.59]);
    expect((f.layout['yaxis'] as Record<string, unknown>)['range']).toEqual([0, 100]);
  });

  it('quantidade: média de equipamentos, sem eixo em %', () => {
    const f = montarFiguraMunicipioConectividade(MUNICIPIO.serie, 'qt_desktop_aluno');
    expect(f.data[0]['y']).toEqual([1.08, 0.73, 0.95]);
    const yaxis = f.layout['yaxis'] as Record<string, unknown>;
    expect(yaxis['ticksuffix']).toBe('');
    expect(yaxis['range']).toBeUndefined();
  });

  it('categoria: barras empilhadas das quatro categorias', () => {
    const f = montarFiguraMunicipioConectividade(MUNICIPIO.serie, 'tp_rede_local');
    expect(f.data.map((t) => t['name'])).toEqual([
      'Sem rede local',
      'Rede local a cabo',
      'Rede local wireless',
      'Rede local a cabo e wireless',
    ]);
    expect(f.layout['barmode']).toBe('stack');
    expect(f.data[2]['y']).toEqual([47.71, 45.83, 63.77]);
  });

  it('escola × demais escolas: duas linhas na presença e anotação da categoria da escola', () => {
    const presenca = montarFiguraEscolaConectividade(ESCOLA.serie, 'in_internet');
    expect(presenca.data.map((t) => t['y'])).toEqual([
      [100, 100, 100],
      [54.82, 46.7, 67.17],
    ]);
    expect(presenca.data[0]['text']).toEqual(['Sim', 'Sim', 'Sim']);
    const categoria = montarFiguraEscolaConectividade(ESCOLA.serie, 'tp_rede_local');
    const anotacoes = categoria.layout['annotations'] as { text: string }[];
    expect(anotacoes.map((a) => a.text)).toEqual([
      'Escola: Rede local wireless',
      'Escola: Rede local wireless',
      'Escola: Rede local a cabo e wireless',
    ]);
  });

  it('sem nenhuma resposta válida no período, não há o que desenhar', () => {
    const semDados = MUNICIPIO.serie.map((p) => ({
      ...p,
      metricas: { in_internet: { ...p.metricas['in_internet'], validas: 0 } },
    }));
    expect(temDadosMunicipio(semDados, 'in_internet')).toBe(false);
    expect(temDadosMunicipio(MUNICIPIO.serie, 'in_internet')).toBe(true);
  });
});

describe('tabelas e cartões', () => {
  it('cartões da escola: valor curto e o complemento na descrição', () => {
    const categoria = montarResumoEscolaConectividade(ESCOLA.serie[2], 'tp_rede_local');
    expect(categoria.map((c) => [c.valor, c.descricao])).toEqual([
      ['Cabo e wireless', 'Rede local a cabo e wireless'],
      ['71,3%', 'Rede local wireless é a mais comum'],
      ['Diferente', 'da categoria mais comum'],
      ['203', '198 com informação válida'],
    ]);
    const vazio = montarResumoEscolaConectividade(null, 'in_internet');
    expect(vazio.map((c) => c.valor)).toEqual(['Sem dados', 'Sem dados', 'Sem dados', 'Sem dados']);
    expect(vazio[2].selo).toBe(false);
  });

  it('uma linha por métrica, na ordem pedida', () => {
    const linhas = montarLinhasEscola(ESCOLA.serie[2], ['in_internet', 'qt_desktop_aluno']);
    expect(linhas.map((l) => [l.metrica, l.escola, l.referencia])).toEqual([
      ['Internet', 'Sim', '67,17% das escolas (133 de 198)'],
      [
        'Desktops para alunos (quantidade)',
        '1 equipamento',
        'Média de 0,57 equipamento por escola (total de 112)',
      ],
    ]);
  });

  it('cartão do ano: cobertura, denominador zero e sem dados', () => {
    expect(montarCartaoAnoConectividade(ULTIMO)).toMatchObject({
      valor: '97,79%',
      linhas: ['226 escolas elegíveis', '221 com informação válida', '5 sem dados'],
      variante: 'com_dados',
    });
    expect(
      montarCartaoAnoConectividade({ ...ULTIMO, situacao: 'denominador_zero', elegiveis: 0 }),
    ).toMatchObject({ valor: 'Não calculada', variante: 'denominador_zero' });
    expect(montarCartaoAnoConectividade({ ...ULTIMO, situacao: 'sem_dados' })).toMatchObject({
      valor: 'Sem dados',
      variante: 'sem_dados',
    });
  });

  it('explica os anos sem comparação', () => {
    expect(descreverSituacaoEscola(ESCOLA.serie[0])).toBeNull();
    expect(
      descreverSituacaoEscola({ ...ESCOLA.serie[0], situacao: 'sem_pares_municipio' }),
    ).toContain('Não há outras escolas elegíveis');
    expect(
      descreverSituacaoEscola({ ...ESCOLA.serie[0], situacao: 'municipio_historico_indisponivel' }),
    ).toContain('não traz o município');
  });
});
