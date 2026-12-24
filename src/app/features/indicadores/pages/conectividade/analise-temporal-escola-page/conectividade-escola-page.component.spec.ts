import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ConectividadeTemporalFacade } from '../../../facades/conectividade-temporal.facade';
import { mapComparacaoConectividadeResponse } from '../../../mappers/conectividade-temporal.mapper';
import amostra from '../../../mocks/amostra-be24-conectividade-escola.json';
import { ComparacaoConectividadeResponseDto } from '../../../models/conectividade-temporal.contrato';
import { ComparacaoEscolaConectividadeModel } from '../../../models/conectividade-temporal.models';
import { EscolaBuscaModel } from '../../../models/infraestrutura.models';
import { ConectividadeEscolaPageComponent } from './conectividade-escola-page.component';

const ESCOLA: EscolaBuscaModel = {
  co_entidade: 15068293,
  nome: 'E M E F CORONEL RAIMUNDO LEAO',
  municipio: 'Cametá',
  codigoMunicipio: 1502103,
  dependencia: 'Municipal',
  localizacao: null,
};
const OUTRA: EscolaBuscaModel = {
  ...ESCOLA,
  co_entidade: 15012345,
  nome: 'EEEM Exemplo',
  municipio: 'Belém',
  codigoMunicipio: 1501402,
  dependencia: 'Estadual',
};
const COMPARACAO = mapComparacaoConectividadeResponse(
  amostra as ComparacaoConectividadeResponseDto,
);

interface Pagina {
  onEscolaChange(co: number | null): void;
  alterar(f: Record<string, unknown>): void;
  metricaEscolhida: { set(v: string): void };
  anoEscolhido: { set(v: number): void };
  tituloGrafico(): string;
  figura(): { data: Record<string, unknown>[] } | null;
}

describe('ConectividadeEscolaPageComponent (FE29, BE24)', () => {
  let fixture: ComponentFixture<ConectividadeEscolaPageComponent>;
  let resposta: Subject<ComparacaoEscolaConectividadeModel>;
  const obter = vi.fn();

  const pagina = () => fixture.componentInstance as unknown as Pagina;
  const el = () => fixture.nativeElement as HTMLElement;
  const texto = () => el().textContent ?? '';
  const render = () => {
    TestBed.tick();
    fixture.detectChanges();
  };

  beforeEach(() => {
    obter.mockReset();
    obter.mockImplementation(() => {
      resposta = new Subject<ComparacaoEscolaConectividadeModel>();
      return resposta;
    });
    TestBed.configureTestingModule({
      imports: [ConectividadeEscolaPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: ConectividadeTemporalFacade,
          useValue: {
            ficticia: false,
            listarEscolasParaBusca: () => of([ESCOLA, OUTRA]),
            listarFiltros: () =>
              of({ metricas: [], anos: [2022, 2023, 2024, 2025], municipios: [] }),
            obterComparacaoEscola: obter,
          },
        },
      ],
    });
    fixture = TestBed.createComponent(ConectividadeEscolaPageComponent);
    fixture.detectChanges();
  });

  it('tela padrão: sem consulta, com o texto inicial, 3 anos no mínimo e as regras', () => {
    expect(obter).not.toHaveBeenCalled();
    expect(texto()).toContain('Conectividade • Análise por Escola');
    expect(texto()).toContain('Selecione uma escola para visualizar a evolução temporal.');
    expect(texto()).toContain('Selecionar no mínimo 3 anos');
    expect(texto()).toContain('A escola selecionada continua como alvo.');
  });

  it('escolher a escola leva município e rede dela para a consulta (referência da mesma rede)', () => {
    pagina().onEscolaChange(ESCOLA.co_entidade);
    render();
    expect(obter).toHaveBeenCalledWith(15068293, {
      rede_ensino: ['Municipal'],
      pibid: null,
      ano_inicio: 2022,
      ano_fim: 2025,
      indicadores: expect.arrayContaining(['in_internet', 'tp_rede_local', 'qt_tablet_aluno']),
    });

    pagina().alterar({ rede: null, pibid: 'com' });
    render();
    expect(obter).toHaveBeenLastCalledWith(
      15068293,
      expect.objectContaining({ rede_ensino: [], pibid: true }),
    );
  });

  it('mostra a escola ao lado das demais, por métrica, com gráfico e tabela', () => {
    pagina().onEscolaChange(ESCOLA.co_entidade);
    render();
    resposta.next(COMPARACAO);
    fixture.detectChanges();

    const cartoes = [...el().querySelectorAll('.resumo-card__valor')].map((v) =>
      v.textContent?.trim(),
    );
    expect(cartoes).toEqual(['Sim', '67,17%', '+32,83 p.p.', '203']);
    expect(texto()).toContain('133 de 198 escolas com o recurso');
    expect(pagina().tituloGrafico()).toBe('Internet: escola × demais escolas do município');
    expect(pagina().figura()?.data).toHaveLength(2);
    expect(texto()).toContain('Escola e referência em 2025');
    expect(texto()).toContain('Referência: demais escolas elegíveis de Cametá no ano.');
    expect(texto()).toContain('Rede local a cabo e wireless');

    pagina().metricaEscolhida.set('qt_desktop_aluno');
    pagina().anoEscolhido.set(2024);
    fixture.detectChanges();
    const depois = [...el().querySelectorAll('.resumo-card__valor')].map((v) =>
      v.textContent?.trim(),
    );
    expect(depois.slice(0, 3)).toEqual(['2', '0,13', '+1,87']);
    expect(texto()).toContain('equipamento por escola (total de 26)');
  });

  it('explica o ano sem informação da escola', () => {
    pagina().onEscolaChange(ESCOLA.co_entidade);
    render();
    const [p2023, p2024, p2025] = COMPARACAO.serie;
    resposta.next({
      ...COMPARACAO,
      serie: [p2023, p2024, { ...p2025, situacao: 'escola_sem_dados', referencia: null }],
    });
    fixture.detectChanges();
    expect(texto()).toContain('A escola não tem informação de conectividade no Censo de 2025.');
  });

  it('filtrar por outro município desmarca a escola e volta ao estado inicial', () => {
    pagina().onEscolaChange(ESCOLA.co_entidade);
    render();
    pagina().alterar({ municipio: 'Belém' });
    render();
    expect(texto()).toContain('Selecione uma escola para visualizar a evolução temporal.');
  });
});
