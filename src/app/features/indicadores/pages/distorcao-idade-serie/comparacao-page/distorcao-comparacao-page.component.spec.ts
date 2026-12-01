import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DistorcaoIdadeSerieFacade } from '../../../facades/distorcao-idade-serie.facade';
import {
  CATALOGO_INDICADORES_DISTORCAO,
  CatalogoDistorcaoModel,
  ComparacaoDistorcaoModel,
  ConsultaComparacaoDistorcao,
  PontoDistorcaoModel,
  infoIndicadorDistorcao,
} from '../../../models/distorcao-idade-serie.models';
import { montarVariacao } from '../../../utils/distorcao-idade-serie';
import { DistorcaoComparacaoPageComponent } from './distorcao-comparacao-page.component';

const BELEM = 1501402;
const ANANINDEUA = 1500800;
const ANOS = [2022, 2023, 2024, 2025];

const CATALOGO: CatalogoDistorcaoModel = {
  municipios: [
    { codigo: ANANINDEUA, nome: 'Ananindeua' },
    { codigo: BELEM, nome: 'Belém' },
  ],
  anos: ANOS,
  dependencias: ['Total', 'Pública', 'Federal', 'Estadual', 'Municipal', 'Privada'],
  localizacoes: ['Total', 'Urbana', 'Rural'],
  indicadores: [...CATALOGO_INDICADORES_DISTORCAO],
  fonte: { nome: 'Fonte de teste', url: null, anosReferencia: ANOS, dataCarga: null },
  ficticio: true,
};

const disponivel = (ano: number, valor: number): PontoDistorcaoModel => ({
  ano,
  valor,
  estado: 'disponivel',
});

function comparacaoDe(
  consulta: ConsultaComparacaoDistorcao,
  pontosPorItem: PontoDistorcaoModel[][],
): ComparacaoDistorcaoModel {
  return {
    modo: consulta.modo,
    indicador: infoIndicadorDistorcao(consulta.indicador)!,
    anos: ANOS,
    series: consulta.itens.map((item, i) => ({
      item,
      municipio: { codigo: item.coMunicipio, nome: item.rotulo },
      pontos: pontosPorItem[i],
      variacao: montarVariacao(pontosPorItem[i], 2022, 2025),
    })),
    fonte: CATALOGO.fonte,
    metodologia: {
      versao: 'v1',
      homologada: false,
      definicao: 'Definição.',
      precisaoCasasDecimais: 1,
      avisos: [],
    },
    ficticio: true,
  };
}

interface Pagina {
  escolherModo(modo: string): void;
  alterar(f: Record<string, unknown>): void;
  aplicar(): void;
  aplicarDesabilitado(): boolean;
  erroItens(): string;
  figura(): { data: unknown[] } | null;
}

describe('DistorcaoComparacaoPageComponent (FE20)', () => {
  let fixture: ComponentFixture<DistorcaoComparacaoPageComponent>;
  let respostas: Subject<ComparacaoDistorcaoModel>;
  const obter = vi.fn();

  const pagina = () => fixture.componentInstance as unknown as Pagina;
  const el = () => fixture.nativeElement as HTMLElement;
  const texto = () => el().textContent?.replace(/\s+/g, ' ') ?? '';
  const ultimaConsulta = () => obter.mock.calls.at(-1)?.[0] as ConsultaComparacaoDistorcao;

  beforeEach(() => {
    obter.mockReset();
    obter.mockImplementation(() => {
      respostas = new Subject<ComparacaoDistorcaoModel>();
      return respostas;
    });
    TestBed.configureTestingModule({
      imports: [DistorcaoComparacaoPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: DistorcaoIdadeSerieFacade,
          useValue: { listarFiltros: () => of(CATALOGO), obterComparacao: obter },
        },
      ],
    });
    fixture = TestBed.createComponent(DistorcaoComparacaoPageComponent);
    fixture.detectChanges();
  });

  it('tela padrão: aviso de dados fictícios, três modos e nenhuma consulta', () => {
    expect(obter).not.toHaveBeenCalled();
    expect(texto()).toContain('Prévia com dados fictícios.');
    const modos = [...el().querySelectorAll('.modos button')].map((b) => [
      b.textContent?.trim(),
      b.getAttribute('aria-pressed'),
    ]);
    expect(modos).toEqual([
      ['Município × Município', 'true'],
      ['Rede × Rede', 'false'],
      ['Urbana × Rural', 'false'],
    ]);
    expect(texto()).toContain('Escolha o que comparar e aplique os filtros');
  });

  it('Município × Município exige de 2 a 3 municípios e mantém o resto fixo', () => {
    expect(pagina().aplicarDesabilitado()).toBe(true);
    pagina().alterar({ municipios: [BELEM] });
    expect(pagina().erroItens()).toBe('Selecione no mínimo 2 itens para comparar.');

    pagina().alterar({ municipios: [BELEM, ANANINDEUA], dependencia: 'Municipal' });
    pagina().aplicar();
    TestBed.tick();

    const consulta = ultimaConsulta();
    expect(consulta.modo).toBe('municipios');
    expect(consulta.itens.map((i) => [i.rotulo, i.dependencia, i.localizacao])).toEqual([
      ['Belém', 'Municipal', 'Total'],
      ['Ananindeua', 'Municipal', 'Total'],
    ]);
    expect([consulta.anoInicio, consulta.anoFim]).toEqual([2022, 2025]);
  });

  it('trocar de modo limpa os itens; Rede × Rede exige município', () => {
    pagina().alterar({ municipios: [BELEM, ANANINDEUA] });
    pagina().escolherModo('dependencias');
    pagina().alterar({ dependencias: ['Municipal', 'Estadual'] });
    expect(pagina().aplicarDesabilitado()).toBe(true);

    pagina().alterar({ municipio: BELEM });
    pagina().aplicar();
    TestBed.tick();
    expect(ultimaConsulta().itens.map((i) => [i.coMunicipio, i.dependencia])).toEqual([
      [BELEM, 'Municipal'],
      [BELEM, 'Estadual'],
    ]);
  });

  it('Urbana × Rural compara as duas localizações do município', () => {
    pagina().escolherModo('localizacoes');
    pagina().alterar({ municipio: BELEM, dependencia: 'Estadual' });
    pagina().aplicar();
    TestBed.tick();
    expect(ultimaConsulta().itens.map((i) => [i.localizacao, i.dependencia])).toEqual([
      ['Urbana', 'Estadual'],
      ['Rural', 'Estadual'],
    ]);
  });

  it('mostra a taxa final de cada item e a diferença em relação ao primeiro', () => {
    pagina().alterar({ municipios: [BELEM, ANANINDEUA] });
    pagina().aplicar();
    TestBed.tick();
    respostas.next(
      comparacaoDe(ultimaConsulta(), [
        ANOS.map((ano) => disponivel(ano, 30)),
        [disponivel(2022, 25), disponivel(2023, 26), disponivel(2024, 27), disponivel(2025, 33.2)],
      ]),
    );
    fixture.detectChanges();

    expect(texto()).toContain('Recorte fixo: Total · Total · Fundamental (total) · 2022–2025');
    const valores = [...el().querySelectorAll('.resumo-card__valor')].map((v) =>
      v.textContent?.trim(),
    );
    expect(valores).toEqual(['30,0%', '33,2%']);
    const descricoes = [...el().querySelectorAll('.resumo-card small')].map((s) =>
      s.textContent?.trim(),
    );
    expect(descricoes).toEqual(['Referência da comparação', '+3,2 p.p. em relação a Belém']);
    expect(pagina().figura()?.data).toHaveLength(2);
    expect(texto()).toContain('−5,0 p.p. em relação a Belém');
  });

  it('erro de um item vira erro da comparação', () => {
    pagina().alterar({ municipios: [BELEM, ANANINDEUA] });
    pagina().aplicar();
    TestBed.tick();
    respostas.error({
      codigo: 'not_found',
      mensagem: 'Município não encontrado na fonte consultada.',
    });
    fixture.detectChanges();
    expect(texto()).toContain('Município não encontrado na fonte consultada.');
  });
});
