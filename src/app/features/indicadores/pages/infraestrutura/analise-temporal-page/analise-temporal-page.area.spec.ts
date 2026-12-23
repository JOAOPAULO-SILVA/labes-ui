import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FONTE_ANALISE_TEMPORAL } from '../../../facades/analise-temporal-area.facade';
import { gerarComparacaoAreaFicticia } from '../../../mocks/analise-temporal-area.mock';
import { EscolaBuscaModel } from '../../../models/infraestrutura.models';
import {
  AREA_ACESSIBILIDADE,
  AREA_ANALISE_TEMPORAL,
  AREA_CONECTIVIDADE,
  ConfigAreaAnaliseTemporal,
} from '../../../utils/area-analise-temporal';
import { AnaliseTemporalPageComponent } from './analise-temporal-page.component';

const ESCOLA: EscolaBuscaModel = {
  co_entidade: 15012345,
  nome: 'EMEF Exemplo',
  municipio: 'Belém',
  codigoMunicipio: 1501402,
  dependencia: 'Municipal',
  localizacao: null,
};

interface PaginaEscola {
  onEscolaChange(co: number): void;
  onIndicadoresChange(marcados: string[] | null): void;
  resumoFiltros(): string;
}

/** A mesma página da aba Escola, configurada para a área de acessibilidade. */
describe('AnaliseTemporalPageComponent (acessibilidade)', () => {
  let fixture: ComponentFixture<AnaliseTemporalPageComponent>;
  const obter = vi.fn();
  const el = () => fixture.nativeElement as HTMLElement;
  const texto = () => el().textContent ?? '';
  const pagina = () => fixture.componentInstance as unknown as PaginaEscola;
  const render = () => {
    TestBed.tick();
    fixture.detectChanges();
  };

  const configurar = (area: ConfigAreaAnaliseTemporal) => {
    obter.mockReset();
    obter.mockImplementation((_co: number, recorte) =>
      of(
        gerarComparacaoAreaFicticia(
          { area: area.area, indicadores: area.indicadores, semente: area.semente },
          ESCOLA,
          recorte,
        ),
      ),
    );

    TestBed.configureTestingModule({
      imports: [AnaliseTemporalPageComponent],
      providers: [
        provideRouter([]),
        { provide: AREA_ANALISE_TEMPORAL, useValue: area },
        {
          provide: FONTE_ANALISE_TEMPORAL,
          useValue: {
            listarEscolasParaBusca: () => of([ESCOLA]),
            listarFiltros: () => of({ metricas: [], anos: [2022, 2023, 2024, 2025] }),
            obterComparacaoEscolaMunicipio: obter,
            obterVisaoTemporalMunicipio: vi.fn(),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(AnaliseTemporalPageComponent);
    fixture.detectChanges();
  };

  beforeEach(() => configurar(AREA_ACESSIBILIDADE));

  it('usa título, abas, regra e aviso de dados fictícios da área', () => {
    expect(texto()).toContain('Acessibilidade • Análise Temporal');
    expect(texto()).toContain(AREA_ACESSIBILIDADE.avisoFicticio!);
    expect(texto()).toContain(
      'O índice representa disponibilidade de acessibilidade, não qualidade escolar.',
    );
    // Só o aviso de prévia cita a infraestrutura, como referência da metodologia.
    const semAviso = texto().replace(AREA_ACESSIBILIDADE.avisoFicticio!, '');
    expect(semAviso.toLowerCase()).not.toContain('infraestrutura');
    const abas = [...el().querySelectorAll('.abas__aba')].map((a) => a.textContent?.trim());
    expect(abas).toEqual(['Análise por Escola', 'Análise por Município', 'Panorama do Pará']);
  });

  it('compõe o índice com os 10 indicadores de acessibilidade', () => {
    (fixture.componentInstance as unknown as { onEscolaChange(co: number): void }).onEscolaChange(
      ESCOLA.co_entidade,
    );
    TestBed.tick();
    fixture.detectChanges();

    expect(obter).toHaveBeenCalledWith(15012345, {
      rede_ensino: ['Municipal'],
      ano_inicio: 2022,
      ano_fim: 2025,
    });
    expect(el().querySelector('plotly-plot')).not.toBeNull();
    expect(el().querySelectorAll('.composicao__item')).toHaveLength(10);
    expect(texto()).toContain(AREA_ACESSIBILIDADE.labels['in_acessibilidade_rampas']);
    expect(texto()).toContain('(10 no total)');
  });

  it('o seletor de indicadores (FE27) restringe o índice, a composição e o resumo', () => {
    expect(texto()).toContain('Seletor de indicadores');
    expect(texto()).toContain('Indicadores de acessibilidade');
    expect(texto()).toContain('10 de 10 selecionados');
    pagina().onEscolaChange(ESCOLA.co_entidade);
    render();

    pagina().onIndicadoresChange(['in_acessibilidade_rampas', 'in_acessibilidade_elevador']);
    render();
    expect(obter).toHaveBeenLastCalledWith(15012345, {
      rede_ensino: ['Municipal'],
      ano_inicio: 2022,
      ano_fim: 2025,
      indicadores: ['in_acessibilidade_rampas', 'in_acessibilidade_elevador'],
    });
    expect(el().querySelectorAll('.composicao__item')).toHaveLength(2);
    expect(texto()).toContain('(2 no total)');
    expect(texto()).toContain('2 de 10 selecionados');
    expect(pagina().resumoFiltros()).toContain('· 2 de 10 indicadores');

    // Marcar todos de novo volta ao padrão da área, sem `indicadores` na consulta.
    pagina().onIndicadoresChange([...AREA_ACESSIBILIDADE.indicadores]);
    render();
    expect(obter).toHaveBeenLastCalledWith(15012345, {
      rede_ensino: ['Municipal'],
      ano_inicio: 2022,
      ano_fim: 2025,
    });
  });

  it('a referência começa na rede da escola (FE27) e pode voltar a todas as redes', () => {
    expect(texto()).toContain('Ao escolher a escola, a referência passa a ser a rede dela.');
    pagina().onEscolaChange(ESCOLA.co_entidade);
    render();
    expect(obter).toHaveBeenLastCalledWith(
      15012345,
      expect.objectContaining({ rede_ensino: ['Municipal'] }),
    );

    (fixture.componentInstance as unknown as { alterar(p: object): void }).alterar({
      redeMunicipio: null,
    });
    render();
    expect(obter).toHaveBeenLastCalledWith(15012345, expect.objectContaining({ rede_ensino: [] }));
  });

  it('sem nenhum indicador marcado, avisa e não consulta', () => {
    pagina().onEscolaChange(ESCOLA.co_entidade);
    render();
    const chamadas = obter.mock.calls.length;
    pagina().onIndicadoresChange([]);
    render();
    expect(obter).toHaveBeenCalledTimes(chamadas);
    expect(texto()).toContain('Selecione no mínimo 1 indicador.');
    // A comparação anterior continua na tela.
    expect(el().querySelectorAll('.composicao__item')).toHaveLength(10);
  });
});

describe('AnaliseTemporalPageComponent (conectividade)', () => {
  it('o seletor traz os 13 indicadores de conectividade', () => {
    TestBed.configureTestingModule({
      imports: [AnaliseTemporalPageComponent],
      providers: [
        provideRouter([]),
        { provide: AREA_ANALISE_TEMPORAL, useValue: AREA_CONECTIVIDADE },
        {
          provide: FONTE_ANALISE_TEMPORAL,
          useValue: {
            listarEscolasParaBusca: () => of([ESCOLA]),
            listarFiltros: () => of({ metricas: [], anos: [2022, 2023, 2024, 2025] }),
            obterComparacaoEscolaMunicipio: vi.fn(),
            obterVisaoTemporalMunicipio: vi.fn(),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(AnaliseTemporalPageComponent);
    fixture.detectChanges();
    const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(texto).toContain('Indicadores de conectividade');
    expect(texto).toContain('13 de 13 selecionados');
  });
});
