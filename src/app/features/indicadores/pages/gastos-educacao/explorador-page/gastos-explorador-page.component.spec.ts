import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GastosExploradorFacade } from '../../../facades/gastos-explorador.facade';
import { mapExploradorGastos } from '../../../mappers/gastos-explorador.mapper';
import { MUNICIPIOS_SIE } from '../../../mocks/distorcao-idade-serie.mock';
import { gerarComparacaoMunicipiosFicticia } from '../../../mocks/gastos-explorador.mock';
import {
  ConsultaExploradorModel,
  ExploradorGastosModel,
  MedidaExplorador,
  ReferenciaExplorador,
} from '../../../models/gastos-explorador.models';
import { ErroComparacaoMunicipioModel } from '../../../models/infraestrutura.models';
import { GastosExploradorPageComponent } from './gastos-explorador-page.component';

const ACARA = 1500206;
const BELEM = 1501402;
const CAMETA = 1502103;
const MOCAJUBA = 1504604;

const nome = (codigo: number) =>
  MUNICIPIOS_SIE.find((m) => m.co_municipio === codigo)?.no_municipio ?? '';

/** A resposta que a facade daria, já mapeada. */
const modelo = (c: ConsultaExploradorModel): ExploradorGastosModel =>
  mapExploradorGastos(
    gerarComparacaoMunicipiosFicticia({
      co_municipio_a: c.principal,
      co_municipio_b: c.comparado,
      exercicio: c.ano,
      estagio: 'liquidada',
    }),
    c,
    false,
    nome,
  );

interface Pagina {
  alterarPrincipal(m: number | null): void;
  alterarComparado(m: number | null): void;
  alterarAno(a: number | null): void;
  alterarMedida(m: MedidaExplorador | null): void;
  alterarReferencia(r: ReferenciaExplorador | null): void;
  alterarBusca(t: string | null): void;
  aplicar(): void;
  limpar(): void;
  tentarNovamente(): void;
  rascunho(): { principal: number | null; comparado: number | null };
  aplicarDesabilitado(): boolean;
  opcoesComparado(): { label: string; value: number }[];
  resumoFiltros(): string;
}

describe('GastosExploradorPageComponent (FE25)', () => {
  let harness: RouterTestingHarness;
  let pagina: Pagina;
  let respostas: Subject<ExploradorGastosModel>[];
  let ficticio: boolean;
  const obterExplorador = vi.fn();

  const raiz = () => harness.routeNativeElement as HTMLElement;
  const texto = () => raiz().textContent ?? '';
  const render = () => harness.detectChanges();
  const linhas = () => [...raiz().querySelectorAll<HTMLTableRowElement>('tbody tr')];
  const linhasVisiveis = () => linhas().filter((l) => !l.hidden);
  const responder = (i = respostas.length - 1) => {
    const consulta = obterExplorador.mock.calls[i][0] as ConsultaExploradorModel;
    respostas[i].next(modelo(consulta));
    render();
  };

  const abrir = async (url: string) => {
    pagina = (await harness.navigateByUrl(url, GastosExploradorPageComponent)) as unknown as Pagina;
    render();
  };

  const consultar = (principal: number, comparado: number) => {
    pagina.alterarPrincipal(principal);
    pagina.alterarComparado(comparado);
    pagina.aplicar();
    render();
  };

  beforeEach(async () => {
    respostas = [];
    ficticio = false;
    obterExplorador.mockReset().mockImplementation(() => {
      const s = new Subject<ExploradorGastosModel>();
      respostas.push(s);
      return s;
    });

    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'explorador', component: GastosExploradorPageComponent }]),
        {
          provide: GastosExploradorFacade,
          useFactory: () => ({
            usaDadosFicticios: ficticio,
            listarMunicipios: () =>
              of([
                { codigo: ACARA, nome: 'Acará' },
                { codigo: BELEM, nome: 'Belém' },
                { codigo: CAMETA, nome: 'Cametá' },
                { codigo: MOCAJUBA, nome: 'Mocajuba' },
              ]),
            obterExplorador,
          }),
        },
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  it('começa sem consulta e só aplica com dois municípios diferentes', async () => {
    await abrir('/explorador');
    expect(texto()).toContain('Selecione dois municípios e clique em "Aplicar"');
    expect(pagina.aplicarDesabilitado()).toBe(true);
    expect(obterExplorador).not.toHaveBeenCalled();

    pagina.alterarPrincipal(MOCAJUBA);
    expect(pagina.opcoesComparado().map((o) => o.value)).not.toContain(MOCAJUBA);
    pagina.alterarComparado(CAMETA);
    expect(pagina.aplicarDesabilitado()).toBe(false);

    // Escolher como principal o município comparado desfaz a comparação.
    pagina.alterarPrincipal(CAMETA);
    expect(pagina.rascunho()).toMatchObject({ principal: CAMETA, comparado: null });
    expect(pagina.aplicarDesabilitado()).toBe(true);
  });

  it('consulta o exercício e a medida e mostra a tabela com os dois municípios e as médias', async () => {
    await abrir('/explorador');
    consultar(MOCAJUBA, CAMETA);
    expect(obterExplorador).toHaveBeenCalledWith({
      principal: MOCAJUBA,
      comparado: CAMETA,
      ano: 2024,
      medida: 'valor',
    });
    expect(texto()).toContain('Carregando a comparação…');
    expect(raiz().querySelector('[aria-busy="true"]')).not.toBeNull();

    responder();
    expect(raiz().querySelector('caption')?.textContent).toContain(
      'Exercício 2024 · Reais nominais (R$) · Mocajuba × Cametá',
    );
    const cabecalhos = [...raiz().querySelectorAll('thead th')].map((th) => th.textContent?.trim());
    expect(cabecalhos[1]).toBe('Mocajuba');
    expect(cabecalhos[2]).toBe('Cametá');
    expect(linhasVisiveis()).toHaveLength(7);
    const fundamental = linhas()[1];
    expect(fundamental.querySelector('th')?.textContent).toContain('Ensino Fundamental');
    expect(fundamental.textContent).toContain('R$ 68.799.916,83');
    expect(fundamental.textContent).toContain('R$ 145.951.631,99');
    expect(fundamental.textContent).toContain('3 de 3 municípios com dado');
    expect(texto()).toContain('Fonte: DCA/Siconfi, Anexo I-E · Exercício 2024');
    expect(texto()).toContain('Limoeiro do Ajuru');
    expect(pagina.resumoFiltros()).toBe(
      'Mocajuba × Cametá · 2024 · Reais nominais (R$) · Média regional',
    );
  });

  it('a referência escolhida só muda o destaque, sem nova consulta', async () => {
    await abrir('/explorador');
    consultar(MOCAJUBA, CAMETA);
    responder();
    const destaque = () =>
      raiz().querySelector('thead .explorador__referencia')?.textContent?.trim() ?? '';
    expect(destaque()).toContain('Média regional');
    expect(destaque()).toContain('Referência escolhida');

    pagina.alterarReferencia('sie');
    pagina.aplicar();
    render();
    expect(obterExplorador).toHaveBeenCalledTimes(1);
    expect(destaque()).toContain('Média do SIE');
    expect(linhas()[0].querySelectorAll('td.explorador__referencia')).toHaveLength(1);
  });

  it('expande e recolhe a função 12 pelo botão, com aria-expanded', async () => {
    await abrir('/explorador');
    consultar(MOCAJUBA, CAMETA);
    responder();
    const botao = raiz().querySelector<HTMLButtonElement>('.explorador__alternar')!;
    expect(botao.getAttribute('aria-expanded')).toBe('true');
    expect(botao.getAttribute('aria-label')).toBe('Recolher as subfunções de Educação');
    expect(botao.getAttribute('aria-controls')?.split(' ')).toHaveLength(6);

    botao.click();
    render();
    expect(botao.getAttribute('aria-expanded')).toBe('false');
    expect(linhasVisiveis().map((l) => l.id)).toEqual(['explorador-linha-12']);
    // As subfunções continuam no DOM (alvo do aria-controls), só ocultas.
    expect(raiz().querySelector('#explorador-linha-12-361')).not.toBeNull();

    botao.click();
    render();
    expect(linhasVisiveis()).toHaveLength(7);
  });

  it('a busca filtra por nome ou código e avisa quando nada casa', async () => {
    await abrir('/explorador');
    consultar(MOCAJUBA, CAMETA);
    responder();

    pagina.alterarBusca('361');
    render();
    expect(linhasVisiveis().map((l) => l.id)).toEqual([
      'explorador-linha-12',
      'explorador-linha-12-361',
    ]);
    expect(raiz().querySelector('.explorador__alternar')).toBeNull();

    pagina.alterarBusca('superior');
    render();
    expect(linhasVisiveis().at(-1)?.textContent).toContain('Ensino Superior');

    pagina.alterarBusca('xyz');
    render();
    expect(linhas()).toHaveLength(0);
    expect(texto()).toContain('Nenhuma classificação encontrada para "xyz".');
  });

  it('distingue ausência (esmaecida, com o motivo) de zero e de falha', async () => {
    await abrir('/explorador?municipio=1500206&comparado=1501402&ano=2025');
    responder();
    const celulaAcara = linhas()[1].querySelector('td')!;
    expect(celulaAcara.textContent).toContain('Sem informação');
    expect(celulaAcara.textContent).toContain('Anexo I-E sem dados no exercício');
    expect(celulaAcara.classList).toContain('tabela-taxas__sem-dados');
    expect(celulaAcara.getAttribute('data-rotulo')).toBe('Acará');
    expect(celulaAcara.querySelector('.explorador__barra')).toBeNull();
    expect(texto()).toContain('Acará não tem informação em 2025');

    const celulaBelem = linhas()[1].querySelectorAll('td')[1];
    expect(celulaBelem.classList).not.toContain('tabela-taxas__sem-dados');
    expect(celulaBelem.querySelector('.explorador__barra')).not.toBeNull();
  });

  it('em erro, limpa a tabela, mostra um alerta e oferece nova tentativa', async () => {
    await abrir('/explorador');
    consultar(MOCAJUBA, CAMETA);
    responder();
    expect(linhas()).toHaveLength(7);

    pagina.alterarAno(2023);
    pagina.aplicar();
    render();
    const erro: ErroComparacaoMunicipioModel = {
      codigo: 'warehouse_unavailable',
      mensagem: 'O serviço de dados está indisponível.',
    };
    respostas[1].error(erro);
    render();
    expect(linhas()).toHaveLength(0);
    const alertas = raiz().querySelectorAll('[role="alert"]');
    expect(alertas).toHaveLength(1);
    expect(alertas[0].textContent).toContain('O serviço de dados está indisponível.');

    const tentar = [...raiz().querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Tentar novamente'),
    )!;
    tentar.click();
    render();
    expect(obterExplorador).toHaveBeenCalledTimes(3);
    responder();
    expect(linhas()).toHaveLength(7);
  });

  it('descarta a resposta atrasada de uma consulta anterior', async () => {
    await abrir('/explorador');
    consultar(MOCAJUBA, CAMETA);
    pagina.alterarComparado(BELEM);
    pagina.aplicar();
    render();
    responder(0);
    expect(linhas()).toHaveLength(0);
    responder(1);
    expect(raiz().querySelector('caption')?.textContent).toContain('Mocajuba × Belém');
  });

  it('lê a consulta da URL e grava a nova ao aplicar', async () => {
    await abrir(
      '/explorador?municipio=1504604&comparado=1502103&ano=2023&medida=participacao&referencia=sie',
    );
    expect(obterExplorador).toHaveBeenCalledWith({
      principal: MOCAJUBA,
      comparado: CAMETA,
      ano: 2023,
      medida: 'participacao',
    });

    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate');
    pagina.alterarComparado(BELEM);
    pagina.aplicar();
    expect(navegar).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: {
          municipio: MOCAJUBA,
          comparado: BELEM,
          ano: 2023,
          medida: 'participacao',
          referencia: 'sie',
        },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      }),
    );
  });

  it('ignora na URL o mesmo município duas vezes e o exercício fora da cobertura', async () => {
    await abrir('/explorador?municipio=1504604&comparado=1504604&ano=2019');
    expect(obterExplorador).not.toHaveBeenCalled();
    expect(pagina.rascunho()).toMatchObject({ principal: MOCAJUBA, comparado: null });
  });

  it('avisa da prévia com dados simulados', async () => {
    ficticio = true;
    await abrir('/explorador');
    expect(texto()).toContain('A consulta comparativa (BE22, #117) já está no labes-api');
  });
});
