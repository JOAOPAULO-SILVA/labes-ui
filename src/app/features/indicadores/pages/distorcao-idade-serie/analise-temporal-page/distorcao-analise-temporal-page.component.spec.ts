import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DistorcaoIdadeSerieFacade } from '../../../facades/distorcao-idade-serie.facade';
import {
  CATALOGO_INDICADORES_DISTORCAO,
  CatalogoDistorcaoModel,
  IndicadorDistorcao,
  PontoDistorcaoModel,
  SerieIndicadorDistorcaoModel,
  SerieTemporalDistorcaoModel,
  infoIndicadorDistorcao,
} from '../../../models/distorcao-idade-serie.models';
import { montarVariacao } from '../../../utils/distorcao-idade-serie';
import { DistorcaoAnaliseTemporalPageComponent } from './distorcao-analise-temporal-page.component';

const BELEM = 1501402;
const ANOS = [2022, 2023, 2024, 2025];

const CATALOGO: CatalogoDistorcaoModel = {
  municipios: [
    { codigo: 1500800, nome: 'Ananindeua' },
    { codigo: BELEM, nome: 'Belém' },
  ],
  anos: ANOS,
  dependencias: ['Total', 'Pública', 'Federal', 'Estadual', 'Municipal', 'Privada'],
  localizacoes: ['Total', 'Urbana', 'Rural'],
  indicadores: [...CATALOGO_INDICADORES_DISTORCAO],
  fonte: {
    nome: 'Fonte de teste',
    url: 'https://inep.exemplo/metodologia',
    anosReferencia: [2022, 2025],
    dataCarga: null,
  },
  ficticio: true,
};

const disponivel = (ano: number, valor: number): PontoDistorcaoModel => ({
  ano,
  valor,
  estado: 'disponivel',
});
const naoInformado = (ano: number): PontoDistorcaoModel => ({
  ano,
  valor: null,
  estado: 'nao_informado',
});
const semRegistro = (ano: number): PontoDistorcaoModel => ({
  ano,
  valor: null,
  estado: 'sem_registro',
});

function serieDe(
  chave: IndicadorDistorcao,
  pontos: PontoDistorcaoModel[],
): SerieIndicadorDistorcaoModel {
  return {
    indicador: infoIndicadorDistorcao(chave)!,
    pontos,
    variacao: montarVariacao(pontos, pontos[0].ano, pontos[pontos.length - 1].ano),
  };
}

const resposta = (series: SerieIndicadorDistorcaoModel[]): SerieTemporalDistorcaoModel => ({
  municipio: { codigo: BELEM, nome: 'Belém' },
  recorte: {
    anoInicio: 2022,
    anoFim: 2025,
    dependencia: 'Municipal',
    localizacao: 'Total',
    indicadores: series.map((s) => s.indicador.chave),
  },
  anos: ANOS,
  series,
  fonte: CATALOGO.fonte,
  metodologia: {
    versao: 'v1',
    homologada: false,
    definicao: 'Definição de teste.',
    precisaoCasasDecimais: 1,
    avisos: ['Aviso da metodologia.'],
  },
  ficticio: true,
});

interface Pagina {
  alterar(f: Record<string, unknown>): void;
  onAnosChange(anos: [number, number]): void;
  aplicar(): void;
  limpar(): void;
  tentarNovamente(): void;
  carregarCatalogo(): void;
  aplicarDesabilitado(): boolean;
  erroIndicadores(): string;
  opcoesMunicipio(): { label: string; value: number }[];
  figura(): { data: Record<string, unknown>[] } | null;
}

describe('DistorcaoAnaliseTemporalPageComponent (FE19)', () => {
  let fixture: ComponentFixture<DistorcaoAnaliseTemporalPageComponent>;
  let respostas: Subject<SerieTemporalDistorcaoModel>;
  const obter = vi.fn();
  const listar = vi.fn<() => Observable<CatalogoDistorcaoModel>>();

  const pagina = () => fixture.componentInstance as unknown as Pagina;
  const el = () => fixture.nativeElement as HTMLElement;
  const texto = () => el().textContent?.replace(/\s+/g, ' ') ?? '';
  const valoresCartoes = () =>
    [...el().querySelectorAll('.resumo-card__valor')].map((v) => v.textContent?.trim());
  const descricoesCartoes = () =>
    [...el().querySelectorAll('.resumo-card small')].map((s) => s.textContent?.trim());
  const cartoesAno = () =>
    [...el().querySelectorAll('.cartao-ano')].map((c) =>
      [...c.querySelectorAll('.cartao-ano__ano, .cartao-ano__rotulo, .taxa-ano')]
        .map((n) => n.textContent?.replace(/\s+/g, ' ').trim())
        .join(' '),
    );

  const aplicarBelem = () => {
    pagina().alterar({ municipio: BELEM });
    pagina().aplicar();
    TestBed.tick();
  };
  const responder = (series: SerieIndicadorDistorcaoModel[]) => {
    respostas.next(resposta(series));
    fixture.detectChanges();
  };

  beforeEach(() => {
    obter.mockReset();
    obter.mockImplementation(() => {
      respostas = new Subject<SerieTemporalDistorcaoModel>();
      return respostas;
    });
    listar.mockReset();
    listar.mockReturnValue(of(CATALOGO));
    TestBed.configureTestingModule({
      imports: [DistorcaoAnaliseTemporalPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: DistorcaoIdadeSerieFacade,
          useValue: { listarFiltros: listar, obterSerieTemporal: obter },
        },
      ],
    });
    fixture = TestBed.createComponent(DistorcaoAnaliseTemporalPageComponent);
    fixture.detectChanges();
  });

  it('tela padrão: avisa que os dados são fictícios e não consulta antes de aplicar', () => {
    expect(obter).not.toHaveBeenCalled();
    expect(texto()).toContain('Prévia com dados fictícios.');
    expect(texto()).toContain('Distorção Idade-Série • Análise Temporal');
    expect(texto()).toContain(
      'Selecione um município para visualizar a evolução da distorção idade-série.',
    );
    expect(valoresCartoes()).toEqual(['—', '—', '—', '—']);
    expect(cartoesAno()[0]).toBe('2022 Selecione um município');
    expect(texto()).toContain('Fonte: Fonte de teste (2022–2025).');
    expect(texto()).not.toContain('Os cartões abaixo indicam');
  });

  it('mostra as abas da distorção idade-série', () => {
    const abas = [...el().querySelectorAll('nav a')].map((a) => a.textContent?.trim());
    expect(abas).toEqual(['Visão geral', 'Análise temporal', 'Análise comparativa']);
  });

  it('lista os municípios do catálogo', () => {
    expect(pagina().opcoesMunicipio()).toEqual([
      { label: 'Ananindeua', value: 1500800 },
      { label: 'Belém', value: BELEM },
    ]);
  });

  it('"Aplicar" exige município e de 1 a 4 etapas ou séries', () => {
    expect(pagina().aplicarDesabilitado()).toBe(true);
    pagina().alterar({ municipio: BELEM });
    expect(pagina().aplicarDesabilitado()).toBe(false);

    pagina().alterar({ indicadores: [] });
    expect(pagina().erroIndicadores()).toBe('Selecione no mínimo 1 etapa ou série.');
    expect(pagina().aplicarDesabilitado()).toBe(true);

    pagina().alterar({
      indicadores: [
        'fundamental_total',
        'fundamental_anos_iniciais',
        'fundamental_anos_finais',
        'medio_total',
        'medio_1_serie',
      ],
    });
    expect(pagina().erroIndicadores()).toBe('Selecione no máximo 4 etapas ou séries.');
    pagina().aplicar();
    TestBed.tick();
    expect(obter).not.toHaveBeenCalled();
  });

  it('por padrão consulta 2022–2025, Total, Total e as quatro etapas', () => {
    aplicarBelem();
    expect(obter).toHaveBeenCalledWith(BELEM, {
      anoInicio: 2022,
      anoFim: 2025,
      dependencia: 'Total',
      localizacao: 'Total',
      indicadores: [
        'fundamental_total',
        'fundamental_anos_iniciais',
        'fundamental_anos_finais',
        'medio_total',
      ],
    });
  });

  it('envia o recorte escolhido, inclusive o intervalo de dois anos 2023–2024', () => {
    pagina().alterar({
      municipio: BELEM,
      dependencia: 'Municipal',
      localizacao: 'Urbana',
      indicadores: ['fundamental_anos_finais'],
    });
    pagina().onAnosChange([2023, 2024]);
    pagina().aplicar();
    TestBed.tick();

    expect(obter).toHaveBeenCalledWith(BELEM, {
      anoInicio: 2023,
      anoFim: 2024,
      dependencia: 'Municipal',
      localizacao: 'Urbana',
      indicadores: ['fundamental_anos_finais'],
    });
  });

  it('com taxas: cartões com a taxa final e a variação, gráfico com lacunas e taxas por ano', () => {
    aplicarBelem();
    fixture.detectChanges();
    expect(el().querySelector('.comparacao-resumo')?.getAttribute('aria-busy')).toBe('true');

    responder([
      serieDe('fundamental_anos_finais', [
        disponivel(2022, 34.1),
        naoInformado(2023),
        disponivel(2024, 0),
        disponivel(2025, 29.8),
      ]),
      serieDe('medio_total', [
        disponivel(2022, 40),
        disponivel(2023, 38.5),
        disponivel(2024, 37),
        semRegistro(2025),
      ]),
    ]);

    expect(texto()).toContain(
      'Os cartões abaixo indicam a taxa de 2025 e a variação desde 2022 (período selecionado: 2022 a 2025).',
    );
    expect(valoresCartoes()).toEqual(['29,8%', 'Sem taxa']);
    expect(descricoesCartoes()).toEqual([
      'Redução de 4,3 p.p. desde 2022',
      'Sem registro neste recorte em 2025',
    ]);
    expect(el().querySelector('.resumo-card small')?.classList).toContain('tendencia--reducao');

    const figura = pagina().figura();
    expect(figura?.data).toHaveLength(2);
    expect(figura?.data[0]['y']).toEqual([34.1, null, 0, 29.8]);
    expect(figura?.data[0]['connectgaps']).toBe(false);
    expect(el().querySelector('plotly-plot')).not.toBeNull();

    expect(cartoesAno()[1]).toBe(
      '2023 Anos finais (EF): Não informado pelo INEP Médio (total): 38,5%',
    );
    expect(cartoesAno()[2]).toContain('Anos finais (EF): 0,0%');
    expect(texto()).toContain('Definição de teste.');
    expect(texto()).toContain('Aviso da metodologia.');
  });

  it('aumento de distorção aparece como aumento, com seta para cima', () => {
    aplicarBelem();
    responder([
      serieDe('fundamental_total', [
        disponivel(2022, 20),
        disponivel(2023, 20.5),
        disponivel(2024, 21),
        disponivel(2025, 21.2),
      ]),
    ]);
    expect(descricoesCartoes()).toEqual(['Aumento de 1,2 p.p. desde 2022']);
    expect(el().querySelector('.resumo-card small .pi-arrow-up')).not.toBeNull();
  });

  it('série inteira sem registro: mensagem própria e nenhum gráfico', () => {
    aplicarBelem();
    responder([serieDe('fundamental_total', ANOS.map(semRegistro))]);

    expect(el().querySelector('plotly-plot')).toBeNull();
    expect(texto()).toContain(
      'A fonte não tem registro de distorção idade-série para este recorte.',
    );
    expect(cartoesAno()[0]).toBe('2022 Fundamental (total): Sem registro neste recorte');
  });

  it('há registro, mas nenhuma taxa publicada: mensagem de período sem taxas', () => {
    aplicarBelem();
    responder([serieDe('fundamental_total', ANOS.map(naoInformado))]);

    expect(el().querySelector('plotly-plot')).toBeNull();
    expect(texto()).toContain('Não há taxas publicadas para este recorte no período selecionado.');
  });

  it('erro não recuperável (município não encontrado) não oferece nova tentativa', () => {
    aplicarBelem();
    respostas.error({
      codigo: 'not_found',
      mensagem: 'Município não encontrado na fonte consultada.',
    });
    fixture.detectChanges();

    expect(texto()).toContain('Município não encontrado na fonte consultada.');
    expect(el().querySelector('.btn-acao')).toBeNull();
  });

  it('erro recuperável oferece "Tentar novamente" e repete a mesma consulta', () => {
    aplicarBelem();
    respostas.error({ codigo: 'internal_error', mensagem: 'Erro ao carregar os dados.' });
    fixture.detectChanges();

    const botao = el().querySelector<HTMLButtonElement>('.btn-acao');
    expect(botao?.textContent?.trim()).toBe('Tentar novamente');
    botao?.click();
    TestBed.tick();
    expect(obter).toHaveBeenCalledTimes(2);
    expect(obter.mock.calls[1]).toEqual(obter.mock.calls[0]);
  });

  it('"Limpar" volta ao estado inicial', () => {
    aplicarBelem();
    responder([
      serieDe(
        'fundamental_total',
        ANOS.map((ano) => disponivel(ano, 20)),
      ),
    ]);
    pagina().limpar();
    TestBed.tick();
    fixture.detectChanges();

    expect(valoresCartoes()).toEqual(['—', '—', '—', '—']);
    expect(texto()).toContain(
      'Selecione um município para visualizar a evolução da distorção idade-série.',
    );
  });

  it('falha no catálogo: mensagem e "Tentar novamente" recarrega os filtros', () => {
    listar.mockReturnValueOnce(throwError(() => new Error('falhou')));
    pagina().carregarCatalogo();
    fixture.detectChanges();

    expect(texto()).toContain('Não foi possível carregar os filtros da distorção idade-série.');
    expect(pagina().aplicarDesabilitado()).toBe(true);

    pagina().tentarNovamente();
    fixture.detectChanges();
    expect(listar).toHaveBeenCalledTimes(3);
    expect(texto()).not.toContain('Não foi possível carregar os filtros');
  });
});
