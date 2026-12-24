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

/** O seletor fica desligado na BE23; esta configuração testa a tela para quando a API o aceitar. */
const COM_SELETOR: ConfigAreaAnaliseTemporal = {
  ...AREA_ACESSIBILIDADE,
  seletorEscola: {
    grupo: 'Seletor de indicadores',
    rotulo: 'Indicadores de acessibilidade',
    dica: 'Todos marcados por padrão.',
    erro: 'Selecione no mínimo 1 indicador.',
  },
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
    expect(texto()).toContain(AREA_ACESSIBILIDADE.avisoFicticio.escola!);
    expect(texto()).toContain(
      'O índice representa disponibilidade de acessibilidade, não qualidade escolar.',
    );
    expect(texto()).toContain('Selecionar no mínimo 3 anos');
    expect(texto().toLowerCase()).not.toContain('infraestrutura');
    const abas = [...el().querySelectorAll('.abas__aba')].map((a) => a.textContent?.trim());
    expect(abas).toEqual(['Análise por Escola', 'Análise por Município', 'Panorama do Pará']);
  });

  it('compõe o índice com as 15 métricas da BE23, sem seletor de indicadores', () => {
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
    expect(el().querySelectorAll('.composicao__item')).toHaveLength(15);
    expect(texto()).toContain(AREA_ACESSIBILIDADE.labels['qt_salas_utilizadas_acessiveis']);
    expect(texto()).toContain('(15 no total)');
    expect(texto()).not.toContain('Seletor de indicadores');
  });

  it('com seletor de indicadores, restringe o índice, a composição e o resumo', () => {
    TestBed.resetTestingModule();
    configurar(COM_SELETOR);
    expect(texto()).toContain('Seletor de indicadores');
    expect(texto()).toContain('Indicadores de acessibilidade');
    expect(texto()).toContain('15 de 15 selecionados');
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
    expect(texto()).toContain('2 de 15 selecionados');
    expect(pagina().resumoFiltros()).toContain('· 2 de 15 indicadores');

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
    TestBed.resetTestingModule();
    configurar(COM_SELETOR);
    pagina().onEscolaChange(ESCOLA.co_entidade);
    render();
    const chamadas = obter.mock.calls.length;
    pagina().onIndicadoresChange([]);
    render();
    expect(obter).toHaveBeenCalledTimes(chamadas);
    expect(texto()).toContain('Selecione no mínimo 1 indicador.');
    // A comparação anterior continua na tela.
    expect(el().querySelectorAll('.composicao__item')).toHaveLength(15);
  });
});
