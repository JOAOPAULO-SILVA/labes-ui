import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GastosEducacaoFacade } from '../../../facades/gastos-educacao.facade';
import { ConsultaAnualGastosModel } from '../../../models/gastos-educacao.models';
import { ErroComparacaoMunicipioModel } from '../../../models/infraestrutura.models';
import { GastosConsultaAnualPageComponent } from './gastos-consulta-anual-page.component';

const MOCAJUBA = 1504604;
const BELEM = 1501402;

const consulta = (nome: string, ano: number, total: number): ConsultaAnualGastosModel => ({
  municipio: { codigo: MOCAJUBA, nome },
  ano,
  fonte: { nome: 'DCA/Siconfi', anexo: 'I-E', dataCarga: '2026-12-07' },
  estagio: 'liquidada',
  recorteContabil: 'recorte_sintetico',
  unidade: 'BRL',
  total: { conta: '12', classificacao: 'Educação (total da função)', valor: total },
  subfuncoes: [
    { conta: '12.361', classificacao: 'Ensino Fundamental', valor: total * 0.4, participacao: 40 },
    { conta: '12.362', classificacao: 'Ensino Médio', valor: 0, participacao: 0 },
    { conta: '12.364', classificacao: 'Ensino Superior', valor: null, participacao: null },
  ],
  ficticio: false,
});

interface Pagina {
  alterarMunicipio(m: number | null): void;
  alterarAno(a: number | null): void;
  aplicar(): void;
  limpar(): void;
  tentarNovamente(): void;
  aplicarDesabilitado(): boolean;
  rascunho(): { municipio: number | null; ano: number | null };
}

describe('GastosConsultaAnualPageComponent (FE22)', () => {
  let fixture: ComponentFixture<GastosConsultaAnualPageComponent>;
  let pagina: Pagina;
  let respostas: Subject<ConsultaAnualGastosModel>[];
  const obterConsultaAnual = vi.fn();
  const listarExercicios = vi.fn();

  const texto = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const render = () => {
    fixture.detectChanges();
  };

  beforeEach(() => {
    respostas = [];
    obterConsultaAnual.mockReset().mockImplementation(() => {
      const s = new Subject<ConsultaAnualGastosModel>();
      respostas.push(s);
      return s;
    });
    listarExercicios
      .mockReset()
      .mockImplementation((co: number) =>
        of({ anos: co === BELEM ? [2023] : [2022, 2023, 2024], ficticio: false }),
      );

    TestBed.configureTestingModule({
      imports: [GastosConsultaAnualPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: GastosEducacaoFacade,
          useValue: {
            usaDadosFicticios: false,
            listarMunicipios: () =>
              of([
                { codigo: BELEM, nome: 'Belém' },
                { codigo: MOCAJUBA, nome: 'Mocajuba' },
              ]),
            listarExercicios,
            obterConsultaAnual,
          },
        },
      ],
    });
    fixture = TestBed.createComponent(GastosConsultaAnualPageComponent);
    pagina = fixture.componentInstance as unknown as Pagina;
    render();
  });

  it('começa sem consulta e só habilita "Aplicar" com município e exercício', () => {
    expect(texto()).toContain('Selecione um município e um exercício');
    expect(pagina.aplicarDesabilitado()).toBe(true);
    pagina.alterarMunicipio(MOCAJUBA);
    // O exercício mais recente vira o padrão.
    expect(pagina.rascunho()).toEqual({ municipio: MOCAJUBA, ano: 2024 });
    expect(pagina.aplicarDesabilitado()).toBe(false);
    expect(obterConsultaAnual).not.toHaveBeenCalled();
  });

  it('mostra total, tabela e fonte da seleção aplicada', () => {
    pagina.alterarMunicipio(MOCAJUBA);
    pagina.aplicar();
    render();
    expect(obterConsultaAnual).toHaveBeenCalledWith(MOCAJUBA, 2024);
    expect(texto()).toContain('Carregando os gastos');

    respostas[0].next(consulta('Mocajuba', 2024, 1000));
    render();
    expect(texto()).toContain('R$ 1.000,00');
    expect(texto()).toContain('40,00%');
    expect(texto()).toContain('R$ 0,00');
    expect(texto()).toContain('Sem informação');
    expect(texto()).toContain('Despesas liquidadas');
    expect(texto()).toContain('Carga de 07/12/2026');
  });

  it('ao trocar o município, sinaliza carregamento e, se falhar, retira os valores anteriores', () => {
    pagina.alterarMunicipio(MOCAJUBA);
    pagina.aplicar();
    render();
    respostas[0].next(consulta('Mocajuba', 2024, 1000));
    render();
    expect(texto()).toContain('R$ 1.000,00');

    pagina.alterarMunicipio(BELEM);
    // Belém não tem 2024: o exercício passa para o disponível.
    expect(pagina.rascunho().ano).toBe(2023);
    pagina.aplicar();
    render();
    expect(obterConsultaAnual).toHaveBeenLastCalledWith(BELEM, 2023);
    expect(texto()).toContain('Carregando os gastos');
    expect(texto()).not.toContain('R$ 1.000,00');

    const erro: ErroComparacaoMunicipioModel = {
      codigo: 'warehouse_unavailable',
      mensagem: 'Erro de carregamento.',
    };
    respostas[1].error(erro);
    render();
    expect(texto()).toContain('Erro de carregamento.');
    expect(texto()).not.toContain('R$ 1.000,00');
    expect(texto()).not.toContain('40,00%');
    expect(texto()).toContain('Tentar novamente');

    pagina.tentarNovamente();
    render();
    expect(obterConsultaAnual).toHaveBeenCalledTimes(3);
  });

  it('município sem exercícios mantém "Aplicar" desabilitado e explica o motivo', () => {
    listarExercicios.mockReturnValue(of({ anos: [], ficticio: false }));
    pagina.alterarMunicipio(MOCAJUBA);
    render();
    expect(pagina.aplicarDesabilitado()).toBe(true);
    expect(texto()).toContain('Não há exercícios carregados para este município.');
  });

  it('"Aplicar" e "Limpar" guardam o município na URL, para as abas manterem a consulta', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    pagina.alterarMunicipio(MOCAJUBA);
    pagina.aplicar();
    expect(navigate).toHaveBeenLastCalledWith(
      [],
      expect.objectContaining({
        queryParams: { municipio: MOCAJUBA },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      }),
    );
    pagina.limpar();
    expect(navigate).toHaveBeenLastCalledWith(
      [],
      expect.objectContaining({ queryParams: { municipio: null } }),
    );
  });

  it('mostra as abas das quatro visões de Gastos com Educação', () => {
    const abas = [...(fixture.nativeElement as HTMLElement).querySelectorAll('nav a')].map((a) =>
      a.textContent?.trim(),
    );
    expect(abas).toEqual([
      'Consulta anual',
      'Análise temporal',
      'Análise por Escola',
      'Explorador',
    ]);
  });

  it('"Limpar" volta ao estado inicial', () => {
    pagina.alterarMunicipio(MOCAJUBA);
    pagina.aplicar();
    render();
    respostas[0].next(consulta('Mocajuba', 2024, 1000));
    pagina.limpar();
    render();
    expect(pagina.rascunho()).toEqual({ municipio: null, ano: null });
    expect(texto()).not.toContain('R$ 1.000,00');
    expect(texto()).toContain('Selecione um município e um exercício');
  });
});

describe('GastosConsultaAnualPageComponent, vindo da série temporal (FE23)', () => {
  it('aplica o município recebido com o exercício mais recente e oferece o link da série', () => {
    const obterConsultaAnual = vi.fn().mockReturnValue(new Subject<ConsultaAnualGastosModel>());
    TestBed.configureTestingModule({
      imports: [GastosConsultaAnualPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ municipio: MOCAJUBA }) } },
        },
        {
          provide: GastosEducacaoFacade,
          useValue: {
            usaDadosFicticios: false,
            listarMunicipios: () => of([{ codigo: MOCAJUBA, nome: 'Mocajuba' }]),
            listarExercicios: () => of({ anos: [2023, 2024], ficticio: false }),
            obterConsultaAnual,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(GastosConsultaAnualPageComponent);
    fixture.detectChanges();

    expect(obterConsultaAnual).toHaveBeenCalledWith(MOCAJUBA, 2024);
    const link = (fixture.nativeElement as HTMLElement).querySelector('a.link-serie');
    expect(link?.textContent).toContain('Ver evolução anual');
    expect(link?.getAttribute('href')).toBe(
      `/indicadores/gastos-educacao/analise-temporal?municipio=${MOCAJUBA}`,
    );
  });
});
