import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GastosEducacaoFacade } from '../../../facades/gastos-educacao.facade';
import {
  CLASSIFICACOES_EDUCACAO,
  ContaEducacao,
  PontoSerieGastoModel,
  SerieGastosEducacaoModel,
} from '../../../models/gastos-educacao.models';
import { ErroComparacaoMunicipioModel } from '../../../models/infraestrutura.models';
import { GastosAnaliseTemporalPageComponent } from './gastos-analise-temporal-page.component';

const MOCAJUBA = 1504604;
const BELEM = 1501402;

type PontoTeste = Omit<PontoSerieGastoModel, 'disponibilidade'> &
  Partial<Pick<PontoSerieGastoModel, 'disponibilidade'>>;

/** Sem `disponibilidade`, valor nulo é conta não declarada e o resto é declarado. */
const comDisponibilidade = (pontos: PontoTeste[]): PontoSerieGastoModel[] =>
  pontos.map((p) => ({
    ...p,
    disponibilidade: p.disponibilidade ?? (p.valor === null ? 'sem_linha' : 'declarado'),
  }));

const serie = (
  conta: ContaEducacao,
  pontos: PontoTeste[],
  nome = 'Mocajuba',
): SerieGastosEducacaoModel => ({
  municipio: { codigo: MOCAJUBA, nome },
  conta,
  classificacao: CLASSIFICACOES_EDUCACAO[conta],
  fonte: { nome: 'DCA/Siconfi', anexo: 'I-E', dataCarga: '2026-12-07' },
  estagio: 'liquidada',
  recorteContabil: 'recorte_sintetico',
  unidade: 'BRL',
  cobertura: pontos.length
    ? { anoInicio: pontos[0].ano, anoFim: pontos[pontos.length - 1].ano }
    : null,
  pontos: comDisponibilidade(pontos),
  ficticio: false,
});

interface Pagina {
  alterarMunicipio(m: number | null): void;
  alterarClassificacao(c: ContaEducacao | null): void;
  aplicar(): void;
  limpar(): void;
  tentarNovamente(): void;
  rascunho(): { municipio: number | null; conta: ContaEducacao };
  tituloGrafico(): string;
  visao(): { figura: { data: Record<string, unknown>[] } | null } | null;
}

describe('GastosAnaliseTemporalPageComponent (FE23)', () => {
  let harness: RouterTestingHarness;
  let pagina: Pagina;
  let respostas: Subject<SerieGastosEducacaoModel>[];
  const obterSerie = vi.fn();

  const texto = () => harness.routeNativeElement?.textContent ?? '';
  const render = () => harness.detectChanges();

  const abrir = async (url: string) => {
    pagina = (await harness.navigateByUrl(
      url,
      GastosAnaliseTemporalPageComponent,
    )) as unknown as Pagina;
    render();
  };

  beforeEach(async () => {
    respostas = [];
    obterSerie.mockReset().mockImplementation(() => {
      const s = new Subject<SerieGastosEducacaoModel>();
      respostas.push(s);
      return s;
    });

    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'serie', component: GastosAnaliseTemporalPageComponent },
          { path: 'indicadores/gastos-educacao/consulta-anual', children: [] },
        ]),
        {
          provide: GastosEducacaoFacade,
          useValue: {
            serieUsaDadosFicticios: false,
            listarMunicipios: () =>
              of([
                { codigo: BELEM, nome: 'Belém' },
                { codigo: MOCAJUBA, nome: 'Mocajuba' },
              ]),
            obterSerie,
          },
        },
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  it('sem município na URL, espera a seleção', async () => {
    await abrir('/serie');
    expect(obterSerie).not.toHaveBeenCalled();
    expect(texto()).toContain('Selecione um município e clique em "Aplicar"');
  });

  it('preserva o município recebido da consulta anual e começa pelo total da Educação', async () => {
    await abrir(`/serie?municipio=${MOCAJUBA}`);
    expect(obterSerie).toHaveBeenCalledWith(MOCAJUBA, '12');
    expect(pagina.rascunho()).toEqual({ municipio: MOCAJUBA, conta: '12' });

    respostas[0].next(
      serie('12', [
        { ano: 2023, valor: 80_367_001.92 },
        { ano: 2024, valor: 81_320_923.06 },
      ]),
    );
    render();
    expect(texto()).toContain('Evolução anual · Educação (total da função)');
    expect(texto()).toContain('R$ 80.367.001,92');
    expect(texto()).toContain('R$ 81.320.923,06');
    expect(texto()).toContain('Exercícios carregados para o município: 2023 a 2024.');
    expect(texto()).toContain('Conta 12 · Despesas liquidadas');

    const voltar = harness.routeNativeElement?.querySelector('a.voltar-link');
    expect(voltar?.textContent).toContain('Voltar à consulta anual');
    expect(voltar?.getAttribute('href')).toBe(
      `/indicadores/gastos-educacao/consulta-anual?municipio=${MOCAJUBA}`,
    );
  });

  it('aceita a classificação da URL', async () => {
    await abrir(`/serie?municipio=${MOCAJUBA}&conta=12.362`);
    expect(obterSerie).toHaveBeenLastCalledWith(MOCAJUBA, '12.362');
  });

  it('ignora classificação inválida na URL e usa o total da Educação', async () => {
    await abrir(`/serie?municipio=${BELEM}&conta=99`);
    expect(obterSerie).toHaveBeenLastCalledWith(BELEM, '12');
  });

  it('trocar a classificação atualiza título, gráfico e tabela juntos', async () => {
    await abrir(`/serie?municipio=${MOCAJUBA}`);
    respostas[0].next(
      serie('12', [
        { ano: 2023, valor: 80_367_001.92 },
        { ano: 2024, valor: 81_320_923.06 },
      ]),
    );
    render();

    pagina.alterarClassificacao('12.362');
    pagina.aplicar();
    render();
    expect(obterSerie).toHaveBeenLastCalledWith(MOCAJUBA, '12.362');
    // Enquanto carrega, nada da classificação anterior fica na tela.
    expect(pagina.tituloGrafico()).toBe('Evolução anual · Ensino Médio');
    expect(texto()).toContain('Carregando a série');
    expect(texto()).not.toContain('R$ 80.367.001,92');

    respostas[1].next(
      serie('12.362', [
        { ano: 2022, valor: 1_200_000 },
        { ano: 2023, valor: null },
        { ano: 2024, valor: 0 },
      ]),
    );
    render();
    expect(texto()).toContain('Evolução anual · Ensino Médio');
    expect(texto()).toContain('Ensino Médio · Mocajuba · Reais nominais (R$)');
    expect(texto()).toContain('Sem informação em 2023');
    expect(texto()).toContain('Zero declarado');
    expect(texto()).toContain('cobertura parcial');
    expect(pagina.visao()?.figura?.data[0]['y']).toEqual([1.2, null, 0]);
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe(`/serie?municipio=${MOCAJUBA}&conta=12.362`);
  });

  it('com um único exercício mostra o valor e a limitação da comparação', async () => {
    await abrir(`/serie?municipio=${MOCAJUBA}`);
    respostas[0].next(serie('12', [{ ano: 2024, valor: 5_000_000 }], 'Gurupá'));
    render();
    expect(texto()).toContain('R$ 5.000.000,00');
    expect(texto()).toContain('Com um único exercício não é possível comparar');
  });

  it('município sem exercícios explica a ausência sem tabela', async () => {
    await abrir(`/serie?municipio=${MOCAJUBA}`);
    respostas[0].next(serie('12', []));
    render();
    expect(texto()).toContain('Não há exercícios carregados para este município');
    expect(harness.routeNativeElement?.querySelector('table')).toBeNull();
  });

  it('em erro, informa a falha, retira os valores e permite tentar de novo', async () => {
    await abrir(`/serie?municipio=${MOCAJUBA}`);
    respostas[0].next(serie('12', [{ ano: 2024, valor: 81_320_923.06 }]));
    render();
    expect(texto()).toContain('R$ 81.320.923,06');

    pagina.alterarMunicipio(BELEM);
    pagina.aplicar();
    render();
    const erro: ErroComparacaoMunicipioModel = {
      codigo: 'warehouse_unavailable',
      mensagem: 'Erro de carregamento.',
    };
    respostas[1].error(erro);
    render();
    expect(texto()).toContain('Erro de carregamento.');
    expect(texto()).not.toContain('R$ 81.320.923,06');
    expect(texto()).toContain('Tentar novamente');

    pagina.tentarNovamente();
    render();
    expect(obterSerie).toHaveBeenCalledTimes(3);
    expect(obterSerie).toHaveBeenLastCalledWith(BELEM, '12');
  });

  it('"Limpar" volta ao estado inicial', async () => {
    await abrir(`/serie?municipio=${MOCAJUBA}&conta=12.361`);
    pagina.limpar();
    render();
    expect(pagina.rascunho()).toEqual({ municipio: null, conta: '12' });
    expect(texto()).toContain('Selecione um município');
  });
});
