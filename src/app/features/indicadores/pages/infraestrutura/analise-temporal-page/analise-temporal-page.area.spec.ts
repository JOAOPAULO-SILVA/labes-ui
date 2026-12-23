import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FONTE_ANALISE_TEMPORAL } from '../../../facades/analise-temporal-area.facade';
import { gerarComparacaoAreaFicticia } from '../../../mocks/analise-temporal-area.mock';
import { EscolaBuscaModel } from '../../../models/infraestrutura.models';
import { AREA_ACESSIBILIDADE, AREA_ANALISE_TEMPORAL } from '../../../utils/area-analise-temporal';
import { AnaliseTemporalPageComponent } from './analise-temporal-page.component';

const ESCOLA: EscolaBuscaModel = {
  co_entidade: 15012345,
  nome: 'EMEF Exemplo',
  municipio: 'Belém',
  codigoMunicipio: 1501402,
  dependencia: 'Municipal',
  localizacao: null,
};

/** A mesma página da aba Escola, configurada para a área de acessibilidade. */
describe('AnaliseTemporalPageComponent (acessibilidade)', () => {
  let fixture: ComponentFixture<AnaliseTemporalPageComponent>;
  const obter = vi.fn();
  const el = () => fixture.nativeElement as HTMLElement;
  const texto = () => el().textContent ?? '';

  beforeEach(() => {
    obter.mockReset();
    obter.mockImplementation((_co: number, recorte) =>
      of(
        gerarComparacaoAreaFicticia(
          {
            area: 'acessibilidade',
            indicadores: AREA_ACESSIBILIDADE.indicadores,
            semente: AREA_ACESSIBILIDADE.semente,
          },
          ESCOLA,
          recorte,
        ),
      ),
    );

    TestBed.configureTestingModule({
      imports: [AnaliseTemporalPageComponent],
      providers: [
        provideRouter([]),
        { provide: AREA_ANALISE_TEMPORAL, useValue: AREA_ACESSIBILIDADE },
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
  });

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
      rede_ensino: [],
      ano_inicio: 2022,
      ano_fim: 2025,
    });
    expect(el().querySelector('plotly-plot')).not.toBeNull();
    expect(el().querySelectorAll('.composicao__item')).toHaveLength(10);
    expect(texto()).toContain(AREA_ACESSIBILIDADE.labels['in_acessibilidade_rampas']);
    expect(texto()).toContain('(10 no total)');
  });
});
