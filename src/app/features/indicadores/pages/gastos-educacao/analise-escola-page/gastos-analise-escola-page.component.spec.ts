import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GastosEscolaFacade } from '../../../facades/gastos-escola.facade';
import { mapComparacaoGastosEscola } from '../../../mappers/gastos-escola.mapper';
import amostras from '../../../mocks/gastos-escola-be21.json';
import { GastosEscolaResponseDto } from '../../../models/gastos-educacao.contrato';
import {
  ComparacaoGastosEscolaModel,
  EscolaGastosModel,
  IndicadorEscolaGastos,
} from '../../../models/gastos-escola.models';
import { ErroComparacaoMunicipioModel } from '../../../models/infraestrutura.models';
import { GastosAnaliseEscolaPageComponent } from './gastos-analise-escola-page.component';

const MOCAJUBA = 1504604;
const BELEM = 1501402;
const ESCOLA = 15000001;

/** Resposta real da BE21 (Mocajuba, Ensino Fundamental, 2024–2025). */
const REAL = mapComparacaoGastosEscola(amostras.completa as GastosEscolaResponseDto, false);

const ESCOLAS: Record<number, EscolaGastosModel[]> = {
  [MOCAJUBA]: [
    { codigo: ESCOLA, nome: 'Escola teste', codigoMunicipio: MOCAJUBA },
    { codigo: 15000002, nome: 'Escola Vila Nova', codigoMunicipio: MOCAJUBA },
  ],
  [BELEM]: [{ codigo: 15000010, nome: 'Escola de Belém', codigoMunicipio: BELEM }],
};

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
  let escolas: Subject<EscolaGastosModel[]> | null;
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
    escolas = null;
    ficticio = false;
    obterComparacao.mockReset().mockImplementation(() => {
      const s = new Subject<ComparacaoGastosEscolaModel>();
      respostas.push(s);
      return s;
    });
    // Por padrão as escolas chegam na hora; `escolas` segura a lista quando o teste pede.
    listarEscolas.mockReset().mockImplementation((co: number) => escolas ?? of(ESCOLAS[co] ?? []));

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
    expect(texto()).toContain('Selecione o município e a escola e clique em "Aplicar".');
    expect(raiz().querySelector('.aviso-municipal')?.textContent).toContain('não gastos da escola');
    expect(texto()).toContain('não demonstra causa e efeito');
    expect(pagina.aplicarDesabilitado()).toBe(true);
    expect(raiz().querySelector('app-aviso-dados-ficticios')).toBeNull();
  });

  it('mostra as três visões de Gastos com Educação, com a aba da escola ativa', async () => {
    await abrir('/escola');
    const abas = [...raiz().querySelectorAll('nav a')].map((a) => a.textContent?.trim());
    expect(abas).toEqual(['Consulta anual', 'Análise temporal', 'Análise por Escola']);
  });

  it('escolher o município carrega as escolas municipais; trocar de município limpa a escola', async () => {
    await abrir('/escola');
    escolas = new Subject<EscolaGastosModel[]>();
    pagina.alterarMunicipio(MOCAJUBA);
    render();
    expect(listarEscolas).toHaveBeenLastCalledWith(MOCAJUBA);
    expect(pagina.carregandoEscolas()).toBe(true);
    escolas.next(ESCOLAS[MOCAJUBA]);
    render();
    expect(pagina.carregandoEscolas()).toBe(false);
    expect(pagina.opcoesEscola()).toEqual([
      { label: 'Escola teste', value: ESCOLA, description: `INEP ${ESCOLA}` },
      { label: 'Escola Vila Nova', value: 15000002, description: 'INEP 15000002' },
    ]);

    pagina.alterarEscola(ESCOLA);
    expect(pagina.aplicarDesabilitado()).toBe(false);
    escolas = null;
    pagina.alterarMunicipio(BELEM);
    render();
    expect(pagina.rascunho().escola).toBeNull();
    expect(pagina.aplicarDesabilitado()).toBe(true);
    expect(pagina.opcoesEscola().map((o) => o.value)).toEqual([15000010]);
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
    await abrir(`/escola?municipio=${MOCAJUBA}&escola=${ESCOLA}&inicio=2024&fim=2025`);
    respostas[0].next(REAL);
    render();
    expect(texto()).toContain(
      'Escola teste (INEP 15000001) · Mocajuba · região imediata de Cametá',
    );
    expect(pagina.tituloGasto()).toBe('Despesa municipal com Ensino Fundamental e média regional');
    expect(pagina.tituloIndicador()).toBe(
      'Índice de Infraestrutura: escola e demais escolas municipais',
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
    expect(linhas).toHaveLength(2);
    expect(linhas[0]).toContain('R$ 68.799.916,83');
    expect(linhas[0]).toContain('R$ 145.951.631,99');
    expect(linhas[0]).toContain('100,00%');
    expect(linhas[0]).not.toContain('Comparação incompleta');
    expect(linhas[1]).toContain('Comparação incompleta');
    expect(linhas[1]).toContain('Anexo I-E sem dados no exercício');

    expect(texto()).toContain('Só um exercício tem despesa municipal e índice da escola');
    expect(texto()).toContain('Despesa municipal: DCA/Siconfi, Anexo I-E');
    expect(texto()).toContain('Região imediata: IBGE');
  });

  it('trocar o indicador atualiza títulos, gráficos e tabela juntos e guarda a consulta na URL', async () => {
    await abrir(`/escola?municipio=${MOCAJUBA}&escola=${ESCOLA}&inicio=2024&fim=2025`);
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
      'Índice de Acessibilidade: escola e demais escolas municipais',
    );
    expect(pagina.visao()).toBeNull();
    expect(texto()).not.toContain('R$ 68.799.916,83');

    respostas[1].next({ ...REAL, indicador: 'acessibilidade', rotuloIndicador: 'Acessibilidade' });
    render();
    expect(texto()).toContain(
      'Sem informação de Acessibilidade da escola no Censo Escolar em 2025.',
    );
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe(
      `/escola?municipio=${MOCAJUBA}&escola=${ESCOLA}&inicio=2024&fim=2025&conta=12.361&indicador=acessibilidade`,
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
