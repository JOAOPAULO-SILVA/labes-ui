import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, catchError, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';

import { AppButtonComponent } from '../../../../../shared/ui/button/app-button.component';
import { AppRangeSliderComponent } from '../../../../../shared/ui/range-slider/app-range-slider.component';
import { AppSelectComponent } from '../../../../../shared/ui/select/app-select.component';
import { AppSelectOption } from '../../../../../shared/ui/select/app-select.types';
import { AbasAnaliseTemporalComponent } from '../../../components/abas-analise-temporal/abas-analise-temporal.component';
import { AvisoDadosFicticiosComponent } from '../../../components/aviso-dados-ficticios/aviso-dados-ficticios.component';
import {
  ComparacaoGraficoComponent,
  ItemLegendaGrafico,
} from '../../../components/comparacao-grafico/comparacao-grafico.component';
import { FiltrosAnaliseComponent } from '../../../components/filtros-analise/filtros-analise.component';
import { PaginaCabecalhoComponent } from '../../../components/pagina-cabecalho/pagina-cabecalho.component';
import { GastosEscolaFacade } from '../../../facades/gastos-escola.facade';
import { CLASSIFICACOES_EDUCACAO } from '../../../models/gastos-educacao.models';
import {
  ANO_FIM_GASTOS_ESCOLA,
  ANO_INICIO_GASTOS_ESCOLA,
  ComparacaoGastosEscolaModel,
  ContaEscolaGastos,
  EscolaGastosModel,
  INDICADORES_ESCOLA_GASTOS,
  IndicadorEscolaGastos,
  ehContaEscolaGastos,
  ehIndicadorEscolaGastos,
} from '../../../models/gastos-escola.models';
import { ErroComparacaoMunicipioModel } from '../../../models/infraestrutura.models';
import { injectTelaCompacta } from '../../../utils/tela-compacta';
import { ABAS_GASTOS_EDUCACAO } from '../abas-gastos-educacao';
import {
  OPCOES_CONTA_ESCOLA,
  OPCOES_INDICADOR_ESCOLA,
  TEXTOS_ANALISE_ESCOLA_GASTOS,
  descreverFontesGastosEscola,
  montarAvisosGastosEscola,
  montarFiguraGastoEscola,
  montarFiguraIndicadorEscola,
  montarLinhasGastosEscola,
} from './analise-escola-gastos';

interface FiltrosEscolaGastos {
  municipio: number | null;
  escola: number | null;
  anos: [number, number];
  conta: ContaEscolaGastos;
  indicador: IndicadorEscolaGastos;
}

type EstadoEscolas =
  | { tipo: 'sem_municipio' }
  | { tipo: 'carregando' }
  | { tipo: 'erro'; erro: ErroComparacaoMunicipioModel }
  | { tipo: 'lista'; escolas: EscolaGastosModel[] };

type EstadoComparacao =
  | { tipo: 'inicial' }
  | { tipo: 'carregando' }
  | { tipo: 'erro'; erro: ErroComparacaoMunicipioModel }
  | { tipo: 'sucesso'; comparacao: ComparacaoGastosEscolaModel };

const LIMITES_ANOS: [number, number] = [ANO_INICIO_GASTOS_ESCOLA, ANO_FIM_GASTOS_ESCOLA];

/** O Ensino Fundamental é a oferta que torna a escola elegível (DAD14), por isso é o padrão. */
const FILTROS_PADRAO: FiltrosEscolaGastos = {
  municipio: null,
  escola: null,
  anos: LIMITES_ANOS,
  conta: '12.361',
  indicador: 'infraestrutura',
};

/** Erros em que tentar de novo pode resolver. */
const ERROS_RECUPERAVEIS = new Set([
  'internal_error',
  'warehouse_unavailable',
  'source_data_inconsistent',
  'network_error',
]);

const inteiro = (valor: string | null): number | null => {
  const n = Number(valor);
  return valor !== null && Number.isInteger(n) && n > 0 ? n : null;
};

/**
 * FE24 (#116) — Análise por Escola em Gastos com Educação (H3 #109, BE21 #115). O primeiro
 * gráfico compara a despesa do município com a média dos demais municípios da região imediata;
 * o segundo, o índice da escola com as demais escolas municipais. Os dois usam o mesmo eixo de
 * anos e saem da mesma resposta, então trocam juntos; durante o carregamento e em erro, os
 * valores anteriores saem da tela.
 */
@Component({
  selector: 'app-gastos-analise-escola-page',
  standalone: true,
  imports: [
    FormsModule,
    AbasAnaliseTemporalComponent,
    AppButtonComponent,
    AppRangeSliderComponent,
    AppSelectComponent,
    AvisoDadosFicticiosComponent,
    ComparacaoGraficoComponent,
    FiltrosAnaliseComponent,
    PaginaCabecalhoComponent,
  ],
  templateUrl: './gastos-analise-escola-page.component.html',
  styleUrls: [
    '../../infraestrutura/analise-temporal-page/analise-temporal-page.component.scss',
    '../../distorcao-idade-serie/visao-geral-page/distorcao-visao-geral-page.component.scss',
    '../consulta-anual-page/gastos-consulta-anual-page.component.scss',
    '../analise-temporal-page/gastos-analise-temporal-page.component.scss',
    './gastos-analise-escola-page.component.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GastosAnaliseEscolaPageComponent {
  private readonly facade = inject(GastosEscolaFacade);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly textos = TEXTOS_ANALISE_ESCOLA_GASTOS;
  protected readonly abas = ABAS_GASTOS_EDUCACAO;
  protected readonly limitesAnos = LIMITES_ANOS;
  protected readonly telaCompacta = injectTelaCompacta();
  protected readonly opcoesConta = OPCOES_CONTA_ESCOLA;
  protected readonly opcoesIndicador = OPCOES_INDICADOR_ESCOLA;
  protected readonly avisoFicticio =
    'Os valores desta análise são simulados no formato da BE21 (#115): despesas, médias regionais, escolas e indicadores escolares não são oficiais. Desative `gastosEscolaFicticia` no environment para consultar a API.';

  private readonly municipios = toSignal(this.facade.listarMunicipios(), { initialValue: [] });
  protected readonly opcoesMunicipio = computed<AppSelectOption<number>[]>(() =>
    this.municipios().map((m) => ({ label: m.nome, value: m.codigo })),
  );

  /** Filtros aplicados (consultados). */
  protected readonly filtros = signal<FiltrosEscolaGastos>(FILTROS_PADRAO);
  /** Filtros em edição; viram consulta só em "Aplicar". */
  protected readonly rascunho = signal<FiltrosEscolaGastos>(FILTROS_PADRAO);
  protected readonly estado = signal<EstadoComparacao>({ tipo: 'inicial' });
  private readonly tentativa = signal(0);

  /** Escolas elegíveis do município e do período em edição (BE21). */
  protected readonly estadoEscolas = signal<EstadoEscolas>({ tipo: 'sem_municipio' });
  private readonly consultaEscolas = computed(
    () => {
      const { municipio, anos } = this.rascunho();
      return municipio === null ? null : { municipio, inicio: anos[0], fim: anos[1] };
    },
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );
  private readonly escolas = computed(() => {
    const e = this.estadoEscolas();
    return e.tipo === 'lista' ? e.escolas : [];
  });
  protected readonly carregandoEscolas = computed(() => this.estadoEscolas().tipo === 'carregando');
  protected readonly opcoesEscola = computed<AppSelectOption<number>[]>(() => {
    const [inicio, fim] = this.rascunho().anos;
    const anosDoPeriodo = fim - inicio + 1;
    return this.escolas().map((e) => ({
      label: e.nome,
      value: e.codigo,
      // Só detalha os anos quando a escola não tem vínculo em todo o período.
      description:
        e.anosElegiveis.length < anosDoPeriodo
          ? `INEP ${e.codigo} · ${this.textos.filtros.vinculoEm(e.anosElegiveis)}`
          : `INEP ${e.codigo}`,
    }));
  });
  protected readonly placeholderEscola = computed(() => {
    const f = this.textos.filtros;
    const e = this.estadoEscolas();
    if (e.tipo === 'sem_municipio') return f.escolaSemMunicipio;
    if (e.tipo === 'carregando') return f.escolaCarregando;
    if (e.tipo === 'erro') return f.escolaErro;
    return e.escolas.length ? f.escolaPlaceholder : f.escolaSemOpcoes;
  });
  protected readonly dicaEscolas = computed(() => {
    const e = this.estadoEscolas();
    return e.tipo === 'erro'
      ? this.textos.filtros.erroEscolas(e.erro.mensagem)
      : this.textos.filtros.dicaEscolas;
  });

  protected readonly aplicarDesabilitado = computed(() => {
    const r = this.rascunho();
    return r.municipio === null || r.escola === null || this.carregandoEscolas();
  });

  protected readonly comparacao = computed(() => {
    const e = this.estado();
    return e.tipo === 'sucesso' ? e.comparacao : null;
  });
  protected readonly carregando = computed(() => this.estado().tipo === 'carregando');
  protected readonly erro = computed(() => {
    const e = this.estado();
    return e.tipo === 'erro' ? e.erro : null;
  });
  protected readonly podeTentarNovamente = computed(() => {
    const erro = this.erro();
    return !!erro && ERROS_RECUPERAVEIS.has(erro.codigo);
  });

  /** Valores simulados nunca aparecem como oficiais. */
  protected readonly ficticio = computed(
    () => this.facade.usaDadosFicticios || !!this.comparacao()?.ficticio,
  );

  private nomeEscola(codigo: number | null): string | null {
    return this.escolas().find((e) => e.codigo === codigo)?.nome ?? null;
  }

  protected readonly resumoFiltros = computed(() => {
    const f = this.filtros();
    const escola = this.comparacao()?.escola.nome ?? this.nomeEscola(f.escola);
    if (f.escola === null || !escola) return 'Nenhuma escola selecionada';
    return [
      escola,
      CLASSIFICACOES_EDUCACAO[f.conta],
      INDICADORES_ESCOLA_GASTOS[f.indicador],
      `${f.anos[0]}–${f.anos[1]}`,
    ].join(' · ');
  });

  /** Tudo o que depende da resposta sai daqui, de uma vez: gráficos, tabela, avisos e fontes. */
  protected readonly visao = computed(() => {
    const c = this.comparacao();
    if (!c) return null;
    const comRotulos = !this.telaCompacta();
    return {
      contexto: `${c.escola.nome} (INEP ${c.escola.codigo}) · ${c.municipio.nome} · região imediata de ${c.regiaoImediata}`,
      figuraGasto: montarFiguraGastoEscola(c, comRotulos),
      figuraIndicador: montarFiguraIndicadorEscola(c, comRotulos),
      legendaGasto: [
        { rotulo: c.municipio.nome, marca: 'escola' },
        { rotulo: this.textos.serieRegional(c.regiaoImediata), marca: 'municipio' },
      ] satisfies ItemLegendaGrafico[],
      linhas: montarLinhasGastosEscola(c),
      legendaTabela: this.textos.legendaTabela(c.escola.nome, c.municipio.nome),
      avisos: montarAvisosGastosEscola(c),
      fontes: descreverFontesGastosEscola(c),
    };
  });

  protected readonly legendaIndicador: readonly ItemLegendaGrafico[] = [
    { rotulo: TEXTOS_ANALISE_ESCOLA_GASTOS.serieEscola, marca: 'escola' },
    { rotulo: TEXTOS_ANALISE_ESCOLA_GASTOS.serieRede, marca: 'municipio' },
  ];

  /** Antes da resposta, os títulos acompanham os filtros aplicados. */
  protected readonly tituloGasto = computed(() =>
    this.textos.tituloGraficoGasto(
      this.comparacao()?.classificacao ?? CLASSIFICACOES_EDUCACAO[this.filtros().conta],
    ),
  );
  protected readonly tituloIndicador = computed(() =>
    this.textos.tituloGraficoIndicador(
      this.comparacao()?.rotuloIndicador ?? INDICADORES_ESCOLA_GASTOS[this.filtros().indicador],
    ),
  );

  private mensagem(semFigura: (c: ComparacaoGastosEscolaModel) => string | null): string | null {
    const e = this.estado();
    if (e.tipo === 'inicial') return this.textos.inicial;
    if (e.tipo === 'erro') return e.erro.mensagem;
    if (e.tipo === 'sucesso') return semFigura(e.comparacao);
    return null;
  }

  protected readonly mensagemGasto = computed(() =>
    this.mensagem((c) =>
      this.visao()?.figuraGasto ? null : this.textos.semGasto(c.classificacao),
    ),
  );
  /** Em erro, a mensagem e a nova tentativa ficam só no primeiro gráfico (um único alerta). */
  protected readonly mensagemIndicador = computed(() =>
    this.erro()
      ? this.textos.semDadosGrafico
      : this.mensagem((c) =>
          this.visao()?.figuraIndicador ? null : this.textos.semIndice(c.rotuloIndicador),
        ),
  );

  constructor() {
    this.lerUrl();

    // Trocar município ou período recarrega as escolas e desfaz a escolha que deixou de valer.
    toObservable(this.consultaEscolas)
      .pipe(
        switchMap((c) =>
          c === null
            ? of<EstadoEscolas>({ tipo: 'sem_municipio' })
            : this.facade.listarEscolas(c.municipio, c.inicio, c.fim).pipe(
                map((escolas): EstadoEscolas => ({ tipo: 'lista', escolas })),
                catchError((erro: ErroComparacaoMunicipioModel) =>
                  of<EstadoEscolas>({ tipo: 'erro', erro }),
                ),
                startWith<EstadoEscolas>({ tipo: 'carregando' }),
              ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((estado) => {
        this.estadoEscolas.set(estado);
        const escola = this.rascunho().escola;
        if (estado.tipo === 'lista' && !estado.escolas.some((e) => e.codigo === escola)) {
          this.rascunho.update((r) => ({ ...r, escola: null }));
        }
      });

    const consulta = computed(() => ({ filtros: this.filtros(), tentativa: this.tentativa() }));
    toObservable(consulta)
      .pipe(
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
        switchMap(({ filtros }) =>
          filtros.escola !== null
            ? this.carregar(filtros)
            : of<EstadoComparacao>({ tipo: 'inicial' }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((estado) => this.estado.set(estado));
  }

  protected alterarMunicipio(municipio: number | null): void {
    if (municipio === this.rascunho().municipio) return;
    // A escola pertence ao município: trocar o município desfaz a escolha.
    this.rascunho.update((r) => ({ ...r, municipio, escola: null }));
  }

  protected alterarEscola(escola: number | null): void {
    this.rascunho.update((r) => ({ ...r, escola }));
  }

  protected alterarAnos(anos: [number, number] | null): void {
    if (anos && anos[1] > anos[0]) this.rascunho.update((r) => ({ ...r, anos }));
  }

  protected alterarConta(conta: ContaEscolaGastos | null): void {
    if (conta) this.rascunho.update((r) => ({ ...r, conta }));
  }

  protected alterarIndicador(indicador: IndicadorEscolaGastos | null): void {
    if (indicador) this.rascunho.update((r) => ({ ...r, indicador }));
  }

  protected aplicar(): void {
    if (this.aplicarDesabilitado()) return;
    this.filtros.set(this.rascunho());
    this.sincronizarUrl();
  }

  /** "Limpar": volta ao padrão, sem município nem escola. */
  protected limpar(): void {
    this.rascunho.set(FILTROS_PADRAO);
    this.filtros.set(FILTROS_PADRAO);
    this.sincronizarUrl();
  }

  /** Abrir a gaveta parte dos filtros aplicados; fechar sem aplicar descarta o rascunho. */
  protected reiniciarRascunho(): void {
    this.rascunho.set(this.filtros());
  }

  protected tentarNovamente(): void {
    this.tentativa.update((n) => n + 1);
  }

  /** Abre já consultando quando a URL traz município e escola (ex.: recarregar a página). */
  private lerUrl(): void {
    const q = this.route.snapshot.queryParamMap;
    const inicio = inteiro(q.get('inicio'));
    const fim = inteiro(q.get('fim'));
    const anosValidos =
      inicio !== null &&
      fim !== null &&
      inicio >= ANO_INICIO_GASTOS_ESCOLA &&
      fim <= ANO_FIM_GASTOS_ESCOLA &&
      fim > inicio;
    const conta = q.get('conta');
    const indicador = q.get('indicador');
    const lidos: FiltrosEscolaGastos = {
      municipio: inteiro(q.get('municipio')),
      escola: inteiro(q.get('escola')),
      anos: anosValidos ? [inicio, fim] : LIMITES_ANOS,
      conta: ehContaEscolaGastos(conta) ? conta : FILTROS_PADRAO.conta,
      indicador: ehIndicadorEscolaGastos(indicador) ? indicador : FILTROS_PADRAO.indicador,
    };
    if (lidos.municipio === null) lidos.escola = null;
    this.rascunho.set(lidos);
    if (lidos.escola !== null) this.filtros.set(lidos);
  }

  /** A URL guarda a consulta: recarregar, voltar ou trocar de aba mantém a seleção. */
  private sincronizarUrl(): void {
    const f = this.filtros();
    const vazio = f.escola === null;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        municipio: f.municipio,
        escola: f.escola,
        conta: vazio ? null : f.conta,
        indicador: vazio ? null : f.indicador,
        inicio: vazio ? null : f.anos[0],
        fim: vazio ? null : f.anos[1],
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private carregar(filtros: FiltrosEscolaGastos): Observable<EstadoComparacao> {
    return this.facade
      .obterComparacao({
        coEntidade: filtros.escola!,
        anoInicio: filtros.anos[0],
        anoFim: filtros.anos[1],
        conta: filtros.conta,
        indicador: filtros.indicador,
      })
      .pipe(
        map((comparacao): EstadoComparacao => ({ tipo: 'sucesso', comparacao })),
        catchError((erro: ErroComparacaoMunicipioModel) =>
          of<EstadoComparacao>({ tipo: 'erro', erro }),
        ),
        startWith<EstadoComparacao>({ tipo: 'carregando' }),
      );
  }
}
