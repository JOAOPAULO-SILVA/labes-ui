import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DistorcaoIdadeSerieFacade } from '../../../facades/distorcao-idade-serie.facade';
import {
  CATALOGO_INDICADORES_DISTORCAO,
  CatalogoDistorcaoModel,
  DEPENDENCIAS_DISTORCAO,
  EstadoTaxaDistorcao,
  LOCALIZACOES_DISTORCAO,
  VisaoGeralDistorcaoModel,
} from '../../../models/distorcao-idade-serie.models';
import { DistorcaoVisaoGeralPageComponent } from './distorcao-visao-geral-page.component';

const ABAETETUBA = 1500107;

const FONTE = {
  nome: 'INEP — Taxas de Distorção Idade-Série',
  url: 'https://www.gov.br/inep',
  anosReferencia: [2022, 2023, 2024, 2025],
  dataCarga: '2026-11-30',
};

const CATALOGO: CatalogoDistorcaoModel = {
  municipios: [
    { codigo: ABAETETUBA, nome: 'Abaetetuba' },
    { codigo: 1500800, nome: 'Ananindeua' },
  ],
  anos: [2022, 2023, 2024, 2025],
  dependencias: [...DEPENDENCIAS_DISTORCAO],
  localizacoes: [...LOCALIZACOES_DISTORCAO],
  indicadores: [...CATALOGO_INDICADORES_DISTORCAO],
  fonte: FONTE,
  ficticio: false,
};

type Taxa = { valor: number | null; estado: EstadoTaxaDistorcao };

const visao = (
  padrao: Taxa = { valor: 17, estado: 'disponivel' },
  taxas: Record<string, Taxa> = {},
): VisaoGeralDistorcaoModel => ({
  municipio: { codigo: ABAETETUBA, nome: 'Abaetetuba' },
  ano: 2025,
  dependencia: 'Total',
  localizacao: 'Total',
  taxas: CATALOGO_INDICADORES_DISTORCAO.map((indicador) => ({
    indicador,
    ...(taxas[indicador.chave] ?? padrao),
  })),
  fonte: FONTE,
  metodologia: {
    versao: 'distorcao-idade-serie-v1-provisoria',
    homologada: false,
    definicao:
      'Percentual de alunos com idade dois anos ou mais acima da recomendada para a série que cursam.',
    precisaoCasasDecimais: 1,
    avisos: [],
  },
  ficticio: false,
});

interface Pagina {
  alterar(f: Record<string, unknown>): void;
  onAnoChange(ano: number | null): void;
  aplicar(): void;
  limpar(): void;
  tentarNovamente(): void;
  aplicarDesabilitado(): boolean;
  opcoesAno(): { label: string; value: number }[];
}

describe('DistorcaoVisaoGeralPageComponent (FE18)', () => {
  let fixture: ComponentFixture<DistorcaoVisaoGeralPageComponent>;
  let resposta: Subject<VisaoGeralDistorcaoModel>;
  const obter = vi.fn();
  const listarFiltros = vi.fn();

  const pagina = () => fixture.componentInstance as unknown as Pagina;
  const el = () => fixture.nativeElement as HTMLElement;
  const texto = () => el().textContent ?? '';
  const valoresCartoes = () =>
    [...el().querySelectorAll('.resumo-card__valor')].map((v) => v.textContent?.trim());
  const titulosCartoes = () =>
    [...el().querySelectorAll('.resumo-card__titulo')].map((v) => v.textContent?.trim());
  const linhasTabela = () =>
    [...el().querySelectorAll('.tabela-taxas tbody tr:not(.tabela-taxas__grupo)')].map((tr) => {
      // Célula com taxa: o texto do <td>; sem taxa: "Sem dados" (span) e o motivo (small).
      const celulas = tr.querySelector('td span') ? 'th, td span, td small' : 'th, td';
      return [...tr.querySelectorAll(celulas)].map((n) => n.textContent?.trim()).join(' | ');
    });

  const aplicarAbaetetuba = () => {
    pagina().alterar({ municipio: ABAETETUBA });
    pagina().aplicar();
    TestBed.tick();
  };
  const responder = (v: VisaoGeralDistorcaoModel) => {
    resposta.next(v);
    fixture.detectChanges();
  };

  beforeEach(() => {
    obter.mockReset();
    obter.mockImplementation(() => {
      resposta = new Subject<VisaoGeralDistorcaoModel>();
      return resposta;
    });
    listarFiltros.mockReset();
    listarFiltros.mockReturnValue(of(CATALOGO));
    TestBed.configureTestingModule({
      imports: [DistorcaoVisaoGeralPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: DistorcaoIdadeSerieFacade,
          useValue: { listarFiltrosVisaoGeral: listarFiltros, obterVisaoGeral: obter },
        },
      ],
    });
    fixture = TestBed.createComponent(DistorcaoVisaoGeralPageComponent);
    fixture.detectChanges();
  });

  it('tela inicial: abas, título, ano padrão e nenhuma consulta antes de escolher município', () => {
    expect(obter).not.toHaveBeenCalled();
    const abas = [...el().querySelectorAll('.abas__aba')].map((a) => a.textContent?.trim());
    expect(abas).toEqual(['Visão geral', 'Análise temporal', 'Análise comparativa']);
    expect(texto()).toContain('Distorção Idade-Série • Visão Geral');
    expect(texto()).toContain('Selecione um município para visualizar a distorção idade-série.');
    expect(titulosCartoes()).toEqual([
      'Fundamental (total) · 2025',
      'Anos iniciais (EF) · 2025',
      'Anos finais (EF) · 2025',
      'Médio (total) · 2025',
    ]);
    expect(valoresCartoes()).toEqual(['—', '—', '—', '—']);
    expect(el().querySelector('.tabela-taxas')).toBeNull();
    expect(texto()).toContain('Ano de referência: 2025');
    expect(pagina().aplicarDesabilitado()).toBe(true);
  });

  it('anos do mais recente ao mais antigo', () => {
    expect(
      pagina()
        .opcoesAno()
        .map((o) => o.value),
    ).toEqual([2025, 2024, 2023, 2022]);
  });

  it('por padrão consulta o último ano, dependência Total e localização Total', () => {
    aplicarAbaetetuba();
    expect(obter).toHaveBeenCalledWith(ABAETETUBA, {
      ano: 2025,
      dependencia: 'Total',
      localizacao: 'Total',
    });
  });

  it('envia ano, dependência e localização escolhidos só ao aplicar', () => {
    pagina().alterar({ municipio: ABAETETUBA, dependencia: 'Municipal', localizacao: 'Rural' });
    pagina().onAnoChange(2023);
    TestBed.tick();
    expect(obter).not.toHaveBeenCalled();

    pagina().aplicar();
    TestBed.tick();
    expect(obter).toHaveBeenCalledWith(ABAETETUBA, {
      ano: 2023,
      dependencia: 'Municipal',
      localizacao: 'Rural',
    });
  });

  it('com dados: cartões, aviso, gráfico, tabela, fonte e regras', () => {
    aplicarAbaetetuba();
    responder(
      visao(
        { valor: 17, estado: 'disponivel' },
        {
          fundamental_anos_iniciais: { valor: 0, estado: 'disponivel' },
          medio_total: { valor: null, estado: 'nao_informado' },
        },
      ),
    );

    expect(valoresCartoes()).toEqual(['17,0%', '0,0%', '17,0%', 'Sem dados']);
    expect(texto()).toContain(
      'Os cartões abaixo indicam as taxas de 2025 em Abaetetuba (dependência Total, localização Total).',
    );
    expect(el().querySelector('plotly-plot')).not.toBeNull();
    expect(texto()).toContain('Taxa de distorção por etapa e série escolar — Abaetetuba · 2025');
    expect(el().querySelector('.tabela-taxas caption')?.textContent?.trim()).toBe(
      'Abaetetuba · 2025 · Dependência Total · Localização Total',
    );
    const linhas = linhasTabela();
    expect(linhas).toHaveLength(17);
    expect(linhas[1]).toBe('Ensino Fundamental — anos iniciais | 0,0%');
    expect(linhas[12]).toBe('Ensino Médio — total | Sem dados | Não informado pelo INEP');
    expect(texto()).toContain(
      'Fonte: INEP — Taxas de Distorção Idade-Série · Ano de referência: 2025 · Dados carregados em 30/11/2026',
    );
    expect(texto()).toContain('Como interpretar');
    expect(texto()).toContain(
      'Esta análise utiliza metodologia em caráter provisório e pendente de homologação.',
    );
  });

  it('dados fictícios: banner de prévia no topo', () => {
    expect(el().querySelector('app-aviso-dados-ficticios')).toBeNull();
    aplicarAbaetetuba();
    responder({ ...visao(), ficticio: true });
    expect(texto()).toContain('Prévia com dados fictícios.');
    expect(texto()).not.toContain('Taxa oficial do INEP');
  });

  it('combinação sem registro: mensagem da REQ08, sem gráfico nem tabela', () => {
    aplicarAbaetetuba();
    responder(visao({ valor: null, estado: 'sem_registro' }));

    expect(el().querySelector('plotly-plot')).toBeNull();
    expect(el().querySelector('.tabela-taxas')).toBeNull();
    expect(texto()).toContain(
      'Não existem registros de distorção idade-série para a combinação de filtros aplicada.',
    );
    expect(valoresCartoes()).toEqual(['Sem dados', 'Sem dados', 'Sem dados', 'Sem dados']);
  });

  it('registros sem taxa: mensagem própria, tabela com "Sem dados" e o motivo', () => {
    aplicarAbaetetuba();
    responder(visao({ valor: null, estado: 'nao_informado' }));

    expect(el().querySelector('plotly-plot')).toBeNull();
    expect(texto()).toContain(
      'O INEP não publicou taxas de distorção idade-série para este recorte.',
    );
    expect(linhasTabela()[0]).toBe(
      'Ensino Fundamental — total | Sem dados | Não informado pelo INEP',
    );
  });

  it('erro 503: mensagem da REQ08 e "Tentar novamente" repete a consulta', () => {
    aplicarAbaetetuba();
    resposta.error({
      codigo: 'warehouse_unavailable',
      mensagem: 'Erro ao carregar os dados. A fonte de dados está indisponível.',
    });
    fixture.detectChanges();

    expect(texto()).toContain('Erro ao carregar os dados. A fonte de dados está indisponível.');
    expect((el().querySelector('.btn-acao') as HTMLButtonElement).textContent?.trim()).toBe(
      'Tentar novamente',
    );
    pagina().tentarNovamente();
    TestBed.tick();
    expect(obter).toHaveBeenCalledTimes(2);
  });

  it('erro 404: mensagem da REQ08, sem "Tentar novamente"', () => {
    aplicarAbaetetuba();
    resposta.error({
      codigo: 'not_found',
      mensagem: 'Município ou recorte não encontrado na base de Distorção Idade-Série.',
    });
    fixture.detectChanges();

    expect(texto()).toContain(
      'Município ou recorte não encontrado na base de Distorção Idade-Série.',
    );
    expect(el().querySelector('.btn-acao')).toBeNull();
  });

  it('falha no catálogo: mensagem de erro e "Tentar novamente" recarrega os filtros', () => {
    // Recria a página com o catálogo falhando na primeira chamada.
    fixture.destroy();
    const erro$ = new Subject<CatalogoDistorcaoModel>();
    listarFiltros.mockReset();
    listarFiltros.mockReturnValueOnce(erro$).mockReturnValue(of(CATALOGO));
    fixture = TestBed.createComponent(DistorcaoVisaoGeralPageComponent);
    fixture.detectChanges();
    erro$.error(new Error('503'));
    fixture.detectChanges();

    expect(texto()).toContain('Erro ao carregar os dados. A fonte de dados está indisponível.');
    pagina().tentarNovamente();
    fixture.detectChanges();
    expect(listarFiltros).toHaveBeenCalledTimes(2);
    expect(pagina().aplicarDesabilitado()).toBe(true);
    pagina().alterar({ municipio: ABAETETUBA });
    expect(pagina().aplicarDesabilitado()).toBe(false);
  });

  it('"Limpar" volta à tela inicial', () => {
    aplicarAbaetetuba();
    responder(visao());

    pagina().limpar();
    TestBed.tick();
    fixture.detectChanges();

    expect(texto()).toContain('Selecione um município para visualizar a distorção idade-série.');
    expect(valoresCartoes()).toEqual(['—', '—', '—', '—']);
    expect(pagina().aplicarDesabilitado()).toBe(true);
  });
});
