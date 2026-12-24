import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ConectividadeTemporalFacade } from '../../../facades/conectividade-temporal.facade';
import { mapMunicipioConectividadeResponse } from '../../../mappers/conectividade-temporal.mapper';
import amostra from '../../../mocks/amostra-be24-conectividade-municipio.json';
import { MunicipioConectividadeTemporalResponseDto } from '../../../models/conectividade-temporal.contrato';
import {
  CHAVES_METRICAS_CONECTIVIDADE,
  MunicipioConectividadeModel,
} from '../../../models/conectividade-temporal.models';
import { ErroComparacaoMunicipioModel } from '../../../models/infraestrutura.models';
import { ConectividadeMunicipioPageComponent } from './conectividade-municipio-page.component';

const CAMETA = 1502103;
const VISAO = mapMunicipioConectividadeResponse(
  amostra as MunicipioConectividadeTemporalResponseDto,
);

interface Pagina {
  alterar(f: Record<string, unknown>): void;
  aplicar(): void;
  limpar(): void;
  tentarNovamente(): void;
  aplicarDesabilitado(): boolean;
  metricaEscolhida: { set(v: string): void };
  anoEscolhido: { set(v: number): void };
  tituloGrafico(): string;
  figura(): { data: Record<string, unknown>[] } | null;
}

describe('ConectividadeMunicipioPageComponent (FE30, BE24)', () => {
  let fixture: ComponentFixture<ConectividadeMunicipioPageComponent>;
  let resposta: Subject<MunicipioConectividadeModel>;
  const obter = vi.fn();

  const pagina = () => fixture.componentInstance as unknown as Pagina;
  const el = () => fixture.nativeElement as HTMLElement;
  const texto = () => el().textContent ?? '';
  const render = () => {
    TestBed.tick();
    fixture.detectChanges();
  };
  const aplicarCameta = (filtros: Record<string, unknown> = {}) => {
    pagina().alterar({ municipio: CAMETA, ...filtros });
    pagina().aplicar();
    render();
  };

  const montar = (ficticia: boolean) => {
    obter.mockReset();
    obter.mockImplementation(() => {
      resposta = new Subject<MunicipioConectividadeModel>();
      return resposta;
    });
    TestBed.configureTestingModule({
      imports: [ConectividadeMunicipioPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: ConectividadeTemporalFacade,
          useValue: {
            ficticia,
            listarFiltros: () =>
              of({
                metricas: [],
                anos: [2022, 2023, 2024, 2025],
                municipios: [
                  { codigo: CAMETA, nome: 'Cametá' },
                  { codigo: 1501402, nome: 'Belém' },
                ],
              }),
            listarEscolasParaBusca: () => of([]),
            obterMunicipio: obter,
          },
        },
      ],
    });
    fixture = TestBed.createComponent(ConectividadeMunicipioPageComponent);
    fixture.detectChanges();
  };

  beforeEach(() => montar(false));

  it('tela padrão: abas, regras por tipo de métrica, sem consulta nem aviso de prévia', () => {
    expect(obter).not.toHaveBeenCalled();
    expect(texto()).toContain('Conectividade • Análise por Município');
    expect(texto()).toContain('Selecione um município e aplique os filtros');
    expect(texto()).toContain('nunca em percentual');
    expect(texto()).not.toContain('simulados');
    expect(pagina().aplicarDesabilitado()).toBe(true);
    const abas = [...el().querySelectorAll('.abas__aba')].map((a) => a.textContent?.trim());
    expect(abas).toEqual(['Análise por Escola', 'Análise por Município', 'Panorama do Pará']);
  });

  it('com a flag ligada, avisa que os dados são simulados', () => {
    TestBed.resetTestingModule();
    montar(true);
    expect(texto()).toContain('Os valores desta análise são simulados.');
  });

  it('aplica município, rede, PIBID, período e métricas na consulta', () => {
    aplicarCameta({
      rede: 'Municipal',
      pibid: 'sem',
      anos: [2023, 2025],
      metricas: ['qt_desktop_aluno', 'in_internet', 'tp_rede_local'],
    });
    expect(obter).toHaveBeenCalledWith(
      { codigo: CAMETA, nome: 'Cametá' },
      {
        rede_ensino: ['Municipal'],
        pibid: false,
        ano_inicio: 2023,
        ano_fim: 2025,
        // Na ordem do catálogo da BE24, não na ordem em que foram marcadas.
        indicadores: ['in_internet', 'tp_rede_local', 'qt_desktop_aluno'],
      },
    );
  });

  it('mostra cartões, gráfico da métrica escolhida, anos e tabela', () => {
    aplicarCameta();
    expect(obter.mock.calls[0][1].indicadores).toEqual([...CHAVES_METRICAS_CONECTIVIDADE]);
    resposta.next(VISAO);
    fixture.detectChanges();

    const cartoes = [...el().querySelectorAll('.resumo-card__valor')].map((v) =>
      v.textContent?.trim(),
    );
    expect(cartoes).toEqual(['226', '221', '97,79%', '3']);
    expect(pagina().tituloGrafico()).toBe('Internet — evolução temporal');
    expect(pagina().figura()?.data[0]['y']).toEqual([59.01, 49.08, 70.59]);
    expect(el().querySelectorAll('.cartao-ano')).toHaveLength(3);
    expect(texto()).toContain('Métricas selecionadas em 2025');
    expect(texto()).toContain('70,59% das escolas (156 de 221)');
    expect(texto()).toContain('Média de 0,95 equipamento por escola (total de 210)');

    pagina().metricaEscolhida.set('qt_desktop_aluno');
    fixture.detectChanges();
    expect(pagina().tituloGrafico()).toBe('Desktops para alunos (quantidade) — evolução temporal');
    expect(pagina().figura()?.data[0]['y']).toEqual([1.08, 0.73, 0.95]);

    pagina().anoEscolhido.set(2023);
    fixture.detectChanges();
    expect(texto()).toContain('Métricas selecionadas em 2023');
    expect(texto()).toContain('59,01% das escolas (131 de 222)');
  });

  it('denominador zero não vira 0% e o erro recuperável oferece "Tentar novamente"', () => {
    aplicarCameta({ rede: 'Federal' });
    resposta.next({
      ...VISAO,
      serie: VISAO.serie.map((p) => ({
        ...p,
        situacao: 'denominador_zero' as const,
        elegiveis: 0,
        comInformacao: 0,
        semDados: 0,
        cobertura: null,
        metricas: {},
      })),
    });
    fixture.detectChanges();
    expect(texto()).toContain('Denominador zero não é 0%');
    expect(texto()).toContain('Não calculada');

    pagina().tentarNovamente();
    render();
    const erro: ErroComparacaoMunicipioModel = {
      codigo: 'warehouse_unavailable',
      mensagem: 'Erro de carregamento.',
    };
    resposta.error(erro);
    fixture.detectChanges();
    expect(texto()).toContain('Erro de carregamento.');
    expect(texto()).toContain('Tentar novamente');
  });

  it('"Limpar" volta ao padrão e sem métrica marcada não aplica', () => {
    pagina().alterar({ municipio: CAMETA, metricas: [] });
    fixture.detectChanges();
    expect(pagina().aplicarDesabilitado()).toBe(true);
    expect(texto()).toContain('Selecione no mínimo 1 métrica.');
    pagina().limpar();
    render();
    expect(obter).not.toHaveBeenCalled();
    expect(texto()).toContain('17 de 17 selecionadas');
  });
});
