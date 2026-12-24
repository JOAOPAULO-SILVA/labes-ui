import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GastosEscolaFacade } from '../../../facades/gastos-escola.facade';
import {
  mapComparacaoGastosEscola,
  mapEscolasElegiveis,
} from '../../../mappers/gastos-escola.mapper';
import amostras from '../../../mocks/gastos-escola-be21.json';
import {
  EscolasElegiveisResponseDto,
  GastosEscolaResponseDto,
} from '../../../models/gastos-educacao.contrato';
import {
  ComparacaoGastosEscolaModel,
  EscolaGastosModel,
  IndicadorEscolaGastos,
} from '../../../models/gastos-escola.models';
import { ErroComparacaoMunicipioModel } from '../../../models/infraestrutura.models';
import { GastosAnaliseEscolaPageComponent } from './gastos-analise-escola-page.component';

const MOCAJUBA = 1504604;
const BELEM = 1501402;
/** E M E F PADRE PEDRO HERMANS: vínculo em 2022–2025. */
const ESCOLA = 15076865;
/** E M E F CAMPO ALEGRE: sem vínculo em 2024. */
const CAMPO_ALEGRE = 15076695;

/** Respostas reais da BE21 (Mocajuba), já mapeadas. */
const REAL = mapComparacaoGastosEscola(amostras.completa as GastosEscolaResponseDto, false);
const ESCOLAS_MOCAJUBA = mapEscolasElegiveis(
  amostras.escolasMocajuba as EscolasElegiveisResponseDto,
  MOCAJUBA,
);
const ESCOLAS_BELEM: EscolaGastosModel[] = [
  {
    codigo: 15000010,
    nome: 'Escola de Belém',
    codigoMunicipio: BELEM,
    anosElegiveis: [2022, 2023, 2024, 2025],
  },
];

/** Escolas elegíveis no período, como a BE21 responde. */
const escolasNoPeriodo = (co: number, inicio: number, fim: number): EscolaGastosModel[] =>
  (co === MOCAJUBA ? ESCOLAS_MOCAJUBA : co === BELEM ? ESCOLAS_BELEM : [])
    .map((e) => ({ ...e, anosElegiveis: e.anosElegiveis.filter((a) => a >= inicio && a <= fim) }))
    .filter((e) => e.anosElegiveis.length > 0);

interface Pagina {
  alterarMunicipio(m: number | null): void;
  alterarEscola(e: number | null): void;
  alterarAnos(a: [number, number] | null): void;
  alterarConta(c: '12' | '12.361' | null): void;
  alterarIndicador(i: IndicadorEscolaGastos | null): void;
  aplicar(): void;
  limpar(): void;
  tentarNovamente(): void;
  reiniciarRascunho(): void;
  rascunho(): {
    municipio: number | null;
    escola: number | null;
    anos: [number, number];
    conta: string;
    indicador: string;
  };
  aplicarDesabilitado(): boolean;
  carregandoEscolas(): boolean;
  opcoesEscola(): { label: string; value: number; description?: string }[];
  placeholderEscola(): string;
  dicaEscolas(): string;
  tituloGasto(): string;
  tituloIndicador(): string;
  podeTentarNovamente(): boolean;
  visao(): {
    linhas: unknown[];
    figuraGasto: { data: Record<string, unknown>[] } | null;
    figuraIndicador: { data: Record<string, unknown>[] } | null;
  } | null;
}

describe('GastosAnaliseEscolaPageComponent (FE24)', () => {
  let harness: RouterTestingHarness;
  let pagina: Pagina;
  let respostas: Subject<ComparacaoGastosEscolaModel>[];
  /** Quando definido, segura a próxima lista de escolas até o teste responder. */
  let escolasPendentes: Subject<EscolaGastosModel[]> | null;
  let ficticio: boolean;
  const obterComparacao = vi.fn();
  const listarEscolas = vi.fn();

  const raiz = () => harness.routeNativeElement as HTMLElement;
  const texto = () => raiz().textContent ?? '';
  const render = () => harness.detectChanges();

  const abrir = async (url: string) => {
    pagina = (await harness.navigateByUrl(
      url,
      GastosAnaliseEscolaPageComponent,
    )) as unknown as Pagina;
    render();
  };

  beforeEach(async () => {
    respostas = [];
    escolasPendentes = null;
    ficticio = false;
    obterComparacao.mockReset().mockImplementation(() => {
      const s = new Subject<ComparacaoGastosEscolaModel>();
      respostas.push(s);
      return s;
    });
    listarEscolas
      .mockReset()
      .mockImplementation(
        (co: number, inicio: number, fim: number): Observable<EscolaGastosModel[]> =>
          escolasPendentes ?? of(escolasNoPeriodo(co, inicio, fim)),
      );

    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'escola', component: GastosAnaliseEscolaPageComponent }]),
        {
          provide: GastosEscolaFacade,
          useFactory: () => ({
            usaDadosFicticios: ficticio,
            listarMunicipios: () =>
              of([
                { codigo: BELEM, nome: 'Belém' },
                { codigo: MOCAJUBA, nome: 'Mocajuba' },
              ]),
            listarEscolas,
            obterComparacao,
          }),
        },
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  it('sem escola na URL, espera a seleção e explica que a despesa é municipal', async () => {
    await abrir('/escola');
    expect(obterComparacao).not.toHaveBeenCalled();
    expect(listarEscolas).not.toHaveBeenCalled();
    expect(texto()).toContain('Selecione o município e a escola e clique em "Aplicar".');
    expect(raiz().querySelector('.aviso-municipal')?.textContent).toContain('não gastos da escola');
    expect(texto()).toContain('não demonstra causa e efeito');
    expect(pagina.aplicarDesabilitado()).toBe(true);
    expect(pagina.placeholderEscola()).toBe('Escolha o município primeiro');
    expect(raiz().querySelector('app-aviso-dados-ficticios')).toBeNull();
  });

  it('mostra as quatro visões de Gastos com Educação', async () => {
    await abrir('/escola');
    const abas = [...raiz().querySelectorAll('nav a')].map((a) => a.textContent?.trim());
    expect(abas).toEqual([
      'Consulta anual',
      'Análise temporal',
      'Análise por Escola',
      'Explorador',
    ]);
  });

  it('escolher o município carrega as escolas elegíveis do período, com os anos de vínculo', async () => {
    await abrir('/escola');
    escolasPendentes = new Subject<EscolaGastosModel[]>();
    pagina.alterarMunicipio(MOCAJUBA);
    render();
    expect(listarEscolas).toHaveBeenLastCalledWith(MOCAJUBA, 2022, 2025);
    expect(pagina.carregandoEscolas()).toBe(true);
    expect(pagina.placeholderEscola()).toBe('Carregando as escolas…');
    escolasPendentes.next(escolasNoPeriodo(MOCAJUBA, 2022, 2025));
    render();
    expect(pagina.carregandoEscolas()).toBe(false);
    expect(pagina.opcoesEscola()).toEqual([
      {
        label: 'E M E F CAMPO ALEGRE',
        value: CAMPO_ALEGRE,
        description: `INEP ${CAMPO_ALEGRE} · vínculo elegível em 2022, 2023 e 2025`,
      },
      { label: 'E M E F PADRE PEDRO HERMANS', value: ESCOLA, description: `INEP ${ESCOLA}` },
      { label: 'E M E I F BELA VISTA', value: 15226204, description: 'INEP 15226204' },
    ]);
    expect(pagina.placeholderEscola()).toBe('Selecione uma escola');
  });

  it('"Aplicar" espera a lista de escolas', async () => {
    await abrir('/escola');
    pagina.alterarMunicipio(MOCAJUBA);
    render();
    pagina.alterarEscola(ESCOLA);
    expect(pagina.aplicarDesabilitado()).toBe(false);
    escolasPendentes = new Subject<EscolaGastosModel[]>();
    pagina.alterarAnos([2023, 2025]);
    render();
    expect(pagina.aplicarDesabilitado()).toBe(true);
    escolasPendentes.next(escolasNoPeriodo(MOCAJUBA, 2023, 2025));
    render();
    expect(pagina.aplicarDesabilitado()).toBe(false);
  });

  it('trocar o período recarrega as escolas e desfaz a escolha que deixou de valer', async () => {
    await abrir('/escola');
    pagina.alterarMunicipio(MOCAJUBA);
    render();
    pagina.alterarEscola(CAMPO_ALEGRE);

    // Campo Alegre tem vínculo em 2023, então continua.
    pagina.alterarAnos([2023, 2024]);
    render();
    expect(listarEscolas).toHaveBeenLastCalledWith(MOCAJUBA, 2023, 2024);
    expect(pagina.rascunho().escola).toBe(CAMPO_ALEGRE);
    expect(pagina.opcoesEscola()[0].description).toBe(
      `INEP ${CAMPO_ALEGRE} · vínculo elegível em 2023`,
    );

    // Trocar o município desfaz a escolha.
    pagina.alterarMunicipio(BELEM);
    render();
    expect(pagina.rascunho().escola).toBeNull();
    expect(pagina.opcoesEscola().map((o) => o.value)).toEqual([15000010]);
  });

  it('escola que sai da lista no novo período é removida da seleção', async () => {
    listarEscolas.mockImplementation((co: number, inicio: number, fim: number) =>
      of(
        inicio === 2024
          ? escolasNoPeriodo(co, inicio, fim).filter((e) => e.codigo !== ESCOLA)
          : escolasNoPeriodo(co, inicio, fim),
      ),
    );
    await abrir('/escola');
    pagina.alterarMunicipio(MOCAJUBA);
    render();
    pagina.alterarEscola(ESCOLA);
    pagina.alterarAnos([2024, 2025]);
    render();
    expect(pagina.rascunho().escola).toBeNull();
    expect(pagina.aplicarDesabilitado()).toBe(true);
  });

  it('município sem escola elegível e falha ao listar as escolas', async () => {
    await abrir('/escola');
    listarEscolas.mockReturnValueOnce(of([]));
    pagina.alterarMunicipio(MOCAJUBA);
    render();
    expect(pagina.placeholderEscola()).toBe('Nenhuma escola elegível no período');

    listarEscolas.mockReturnValueOnce(
      throwError(
        (): ErroComparacaoMunicipioModel => ({
          codigo: 'warehouse_unavailable',
          mensagem: 'Serviço indisponível.',
        }),
      ),
    );
    pagina.alterarMunicipio(BELEM);
    render();
    expect(pagina.placeholderEscola()).toBe('Não foi possível carregar as escolas');
    expect(pagina.dicaEscolas()).toContain('Serviço indisponível.');
    expect(pagina.opcoesEscola()).toEqual([]);
  });

  it('com município e escola na URL, consulta com o padrão: 2022–2025, Fundamental e Infraestrutura', async () => {
    await abrir(`/escola?municipio=${MOCAJUBA}&escola=${ESCOLA}`);
    expect(obterComparacao).toHaveBeenCalledWith({
      coEntidade: ESCOLA,
      anoInicio: 2022,
      anoFim: 2025,
      conta: '12.361',
      indicador: 'infraestrutura',
    });
    expect(pagina.rascunho().escola).toBe(ESCOLA);
    expect(texto()).toContain('Carregando a comparação da escola');
  });

  it('aceita os filtros válidos da URL', async () => {
    await abrir(
      `/escola?municipio=${MOCAJUBA}&escola=${ESCOLA}&conta=12&indicador=conectividade&inicio=2023&fim=2025`,
    );
    expect(obterComparacao).toHaveBeenLastCalledWith({
      coEntidade: ESCOLA,
      anoInicio: 2023,
      anoFim: 2025,
      conta: '12',
      indicador: 'conectividade',
    });
    expect(listarEscolas).toHaveBeenLastCalledWith(MOCAJUBA, 2023, 2025);
  });

  it('ignora filtros inválidos da URL e usa o padrão', async () => {
    await abrir(
      `/escola?municipio=${MOCAJUBA}&escola=${ESCOLA}&conta=12.362&indicador=x&inicio=2025&fim=2024`,
    );
    expect(obterComparacao).toHaveBeenLastCalledWith({
      coEntidade: ESCOLA,
      anoInicio: 2022,
      anoFim: 2025,
      conta: '12.361',
      indicador: 'infraestrutura',
    });
  });

  it('escola sem município na URL não é consultada', async () => {
    await abrir(`/escola?escola=${ESCOLA}`);
    expect(obterComparacao).not.toHaveBeenCalled();
    expect(pagina.rascunho().escola).toBeNull();
  });

  it('mostra a resposta da BE21: contexto, os dois gráficos, tabela, avisos e fontes', async () => {
    await abrir(`/escola?municipio=${MOCAJUBA}&escola=${ESCOLA}`);
    respostas[0].next(REAL);
    render();
    expect(texto()).toContain(
      'E M E F PADRE PEDRO HERMANS (INEP 15076865) · Mocajuba · região imediata de Cametá',
    );
    expect(pagina.tituloGasto()).toBe('Despesa municipal com Ensino Fundamental e média regional');
    expect(pagina.tituloIndicador()).toBe(
      'Infraestrutura: % de respostas positivas da escola e das demais escolas municipais',
    );
    expect(texto()).toContain('Despesa municipal com Ensino Fundamental e média regional');
    const series = (f: { data: Record<string, unknown>[] } | null | undefined) =>
      f?.data.map((d) => d['name']);
    expect(series(pagina.visao()?.figuraGasto)).toEqual(['Mocajuba', 'Média da região de Cametá']);
    expect(series(pagina.visao()?.figuraIndicador)).toEqual([
      'Escola selecionada',
      'Média das demais escolas municipais',
    ]);

    const linhas = [...raiz().querySelectorAll('table tbody tr')].map((tr) =>
      tr.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(linhas).toHaveLength(4);
    expect(linhas[2]).toContain('R$ 68.799.916,83');
    expect(linhas[2]).toContain('R$ 145.951.631,99');
    expect(linhas[2]).toContain('52,94%');
    expect(linhas[2]).toContain('9 de 17 respostas positivas');
    expect(linhas[2]).not.toContain('Comparação incompleta');
    expect(linhas[3]).toContain('Comparação incompleta');
    expect(linhas[3]).toContain('Anexo I-E sem dados no exercício');
    // Só a célula sem valor fica esmaecida; o índice com cobertura não.
    const celulas = raiz().querySelectorAll('table tbody tr:last-child td');
    expect(celulas[0].classList).toContain('tabela-taxas__sem-dados');
    expect(celulas[2].classList).not.toContain('tabela-taxas__sem-dados');
    expect(celulas[2].getAttribute('data-rotulo')).toBe('Indicador da escola');

    expect(texto()).toContain('aparecem juntos em 3 de 4 exercícios');
    expect(texto()).toContain('Despesa municipal: DCA/Siconfi, Anexo I-E');
    expect(texto()).toContain('Região imediata: IBGE');
    expect(texto()).toContain('percentual de respostas positivas');
  });

  it('trocar o indicador atualiza títulos, gráficos e tabela juntos e guarda a consulta na URL', async () => {
    await abrir(`/escola?municipio=${MOCAJUBA}&escola=${ESCOLA}&inicio=2022&fim=2025`);
    respostas[0].next(REAL);
    render();
    expect(texto()).toContain('R$ 68.799.916,83');

    pagina.alterarIndicador('acessibilidade');
    // Antes de aplicar, nada muda.
    expect(pagina.tituloIndicador()).toContain('Infraestrutura');
    pagina.aplicar();
    render();
    expect(obterComparacao).toHaveBeenLastCalledWith(
      expect.objectContaining({ indicador: 'acessibilidade' }),
    );
    // Enquanto carrega, os valores anteriores saem da tela.
    expect(pagina.tituloIndicador()).toBe(
      'Acessibilidade: % de respostas positivas da escola e das demais escolas municipais',
    );
    expect(pagina.visao()).toBeNull();
    expect(texto()).not.toContain('R$ 68.799.916,83');

    respostas[1].next({
      ...REAL,
      indicador: 'acessibilidade',
      rotuloIndicador: 'Acessibilidade',
      pontos: REAL.pontos.map((p) => ({
        ...p,
        coberturaIndicador: { positivos: 1, validos: 9, total: 10 },
      })),
    });
    render();
    expect(texto()).toContain(
      'parte dos itens de Acessibilidade da escola ficou sem resposta válida',
    );
    expect(texto()).toContain('Indicador escolar (Acessibilidade)');
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe(
      `/escola?municipio=${MOCAJUBA}&escola=${ESCOLA}&inicio=2022&fim=2025&conta=12.361&indicador=acessibilidade`,
    );
  });

  it('o período precisa de dois exercícios', async () => {
    await abrir('/escola');
    pagina.alterarAnos([2024, 2024]);
    expect(pagina.rascunho().anos).toEqual([2022, 2025]);
    pagina.alterarAnos([2023, 2024]);
    expect(pagina.rascunho().anos).toEqual([2023, 2024]);
  });

  it('em erro recuperável, retira os valores e permite tentar de novo', async () => {
    await abrir(`/escola?municipio=${MOCAJUBA}&escola=${ESCOLA}`);
    respostas[0].next(REAL);
    render();

    pagina.alterarConta('12');
    pagina.aplicar();
    render();
    const erro: ErroComparacaoMunicipioModel = {
      codigo: 'warehouse_unavailable',
      mensagem: 'Erro de carregamento.',
    };
    respostas[1].error(erro);
    render();
    expect(texto()).toContain('Erro de carregamento.');
    // Um único alerta: o segundo gráfico só diz que não há dados.
    expect(raiz().querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(texto().match(/Erro de carregamento\./g)).toHaveLength(1);
    expect(texto()).toContain('Sem dados para exibir.');
    expect(raiz().querySelector('table')).toBeNull();
    expect(pagina.podeTentarNovamente()).toBe(true);
    expect(texto()).toContain('Tentar novamente');

    pagina.tentarNovamente();
    render();
    expect(obterComparacao).toHaveBeenCalledTimes(3);
    expect(obterComparacao).toHaveBeenLastCalledWith(expect.objectContaining({ conta: '12' }));
  });

  it('escola sem vínculo elegível explica o motivo, sem oferecer nova tentativa', async () => {
    await abrir(`/escola?municipio=${MOCAJUBA}&escola=${ESCOLA}`);
    respostas[0].error({
      codigo: 'not_found',
      mensagem: 'A escola não tem vínculo elegível no período escolhido.',
    } satisfies ErroComparacaoMunicipioModel);
    render();
    expect(texto()).toContain('A escola não tem vínculo elegível no período escolhido.');
    expect(pagina.podeTentarNovamente()).toBe(false);
    expect(texto()).not.toContain('Tentar novamente');
  });

  it('"Limpar" volta ao estado inicial e tira a consulta da URL', async () => {
    await abrir(`/escola?municipio=${MOCAJUBA}&escola=${ESCOLA}&conta=12`);
    respostas[0].next(REAL);
    render();
    pagina.limpar();
    render();
    expect(pagina.rascunho()).toEqual({
      municipio: null,
      escola: null,
      anos: [2022, 2025],
      conta: '12.361',
      indicador: 'infraestrutura',
    });
    expect(texto()).toContain('Selecione o município e a escola');
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/escola');
  });

  it('com dados fictícios, avisa desde a abertura', async () => {
    ficticio = true;
    await abrir('/escola');
    expect(raiz().querySelector('app-aviso-dados-ficticios')?.textContent).toContain('BE21');
  });
});
