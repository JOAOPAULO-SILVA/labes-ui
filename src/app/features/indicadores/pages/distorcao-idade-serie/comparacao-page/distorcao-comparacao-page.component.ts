import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Observable, catchError, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';

import { AppButtonComponent } from '../../../../../shared/ui/button/app-button.component';
import { AppMultiSelectComponent } from '../../../../../shared/ui/multi-select/app-multi-select.component';
import { AppRangeSliderComponent } from '../../../../../shared/ui/range-slider/app-range-slider.component';
import { AppRangeValue } from '../../../../../shared/ui/range-slider/app-range-slider.types';
import { AppSelectComponent } from '../../../../../shared/ui/select/app-select.component';
import { AppSelectOption } from '../../../../../shared/ui/select/app-select.types';
import { AbasAnaliseTemporalComponent } from '../../../components/abas-analise-temporal/abas-analise-temporal.component';
import { AvisoDadosFicticiosComponent } from '../../../components/aviso-dados-ficticios/aviso-dados-ficticios.component';
import { ComparacaoGraficoComponent } from '../../../components/comparacao-grafico/comparacao-grafico.component';
import { ComparacaoResumoComponent } from '../../../components/comparacao-resumo/comparacao-resumo.component';
import { FiltrosAnaliseComponent } from '../../../components/filtros-analise/filtros-analise.component';
import { PaginaCabecalhoComponent } from '../../../components/pagina-cabecalho/pagina-cabecalho.component';
import { TaxasPorAnoComponent } from '../../../components/taxas-por-ano/taxas-por-ano.component';
import { DistorcaoIdadeSerieFacade } from '../../../facades/distorcao-idade-serie.facade';
import { TEXTOS_COMPARACAO } from '../../../mappers/comparacao-grafico.mapper';
import {
  CATALOGO_INDICADORES_DISTORCAO,
  CatalogoDistorcaoModel,
  ComparacaoDistorcaoModel,
  ConsultaComparacaoDistorcao,
  DEPENDENCIAS_DISTORCAO,
  DependenciaDistorcao,
  LOCALIZACOES_DISTORCAO,
  LocalizacaoDistorcao,
  ModoComparacaoDistorcao,
} from '../../../models/distorcao-idade-serie.models';
import { ErroComparacaoMunicipioModel } from '../../../models/infraestrutura.models';
import {
  PRECISAO_PADRAO_DISTORCAO,
  formatarPontosPercentuais,
  taxaDisponivel,
} from '../../../utils/distorcao-idade-serie';
import { injectTelaCompacta } from '../../../utils/tela-compacta';
import {
  ABAS_DISTORCAO,
  ROTULO_NAVEGACAO_DISTORCAO,
  SerieGraficoDistorcao,
  TEXTOS_DISTORCAO,
  corDaSerie,
  limitesDosAnos,
  montarCartoesTaxasAno,
  montarCartoesTaxasAnoVazios,
  montarFiguraDistorcao,
  montarRegrasDistorcao,
} from '../distorcao-telas';
import {
  FILTROS_COMPARACAO_DISTORCAO_PADRAO,
  FiltrosComparacaoDistorcao,
  MODOS_COMPARACAO_DISTORCAO,
  TEXTOS_COMPARACAO_DISTORCAO,
  comparacaoValida,
  descreverRecorteFixo,
  diferencaNoAno,
  erroItensComparacao,
  montarItensComparacao,
  montarResumoComparacaoDistorcao,
} from './comparacao-distorcao';

type EstadoCatalogo =
  | { tipo: 'carregando' }
  | { tipo: 'erro' }
  | { tipo: 'pronto'; catalogo: CatalogoDistorcaoModel };

type EstadoComparacao =
  | { tipo: 'inicial' }
  | { tipo: 'carregando' }
  | { tipo: 'erro'; erro: ErroComparacaoMunicipioModel }
  | { tipo: 'sucesso'; comparacao: ComparacaoDistorcaoModel };

const ERROS_RECUPERAVEIS = new Set([
  'internal_error',
  'warehouse_unavailable',
  'source_data_inconsistent',
  'network_error',
]);

/**
 * FE20 — compara a taxa de distorção idade-série entre municípios, redes ou localizações
 * (um modo por vez), com o restante do recorte fixo. Uma consulta da BE17 por item; a
 * diferença em p.p. é em relação ao primeiro item e só existe quando as duas taxas existem.
 */
@Component({
  selector: 'app-distorcao-comparacao-page',
  standalone: true,
  imports: [
    FormsModule,
    AppButtonComponent,
    AppMultiSelectComponent,
    AppRangeSliderComponent,
    AppSelectComponent,
    AbasAnaliseTemporalComponent,
    AvisoDadosFicticiosComponent,
    ComparacaoGraficoComponent,
    ComparacaoResumoComponent,
    FiltrosAnaliseComponent,
    PaginaCabecalhoComponent,
    TaxasPorAnoComponent,
  ],
  templateUrl: './distorcao-comparacao-page.component.html',
  styleUrls: [
    '../../infraestrutura/analise-temporal-page/analise-temporal-page.component.scss',
    '../analise-temporal-page/distorcao-analise-temporal-page.component.scss',
    './distorcao-comparacao-page.component.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DistorcaoComparacaoPageComponent implements OnInit {
  private readonly facade = inject(DistorcaoIdadeSerieFacade);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly textos = TEXTOS_COMPARACAO_DISTORCAO;
  protected readonly modos = MODOS_COMPARACAO_DISTORCAO;
  protected readonly abas = ABAS_DISTORCAO;
  protected readonly rotuloNavegacao = ROTULO_NAVEGACAO_DISTORCAO;
  protected readonly telaCompacta = injectTelaCompacta();

  protected readonly estadoCatalogo = signal<EstadoCatalogo>({ tipo: 'carregando' });
  protected readonly filtros = signal<FiltrosComparacaoDistorcao>(
    FILTROS_COMPARACAO_DISTORCAO_PADRAO,
  );
  protected readonly rascunho = signal<FiltrosComparacaoDistorcao>(
    FILTROS_COMPARACAO_DISTORCAO_PADRAO,
  );
  protected readonly estado = signal<EstadoComparacao>({ tipo: 'inicial' });
  private readonly tentativa = signal(0);

  protected readonly catalogo = computed(() => {
    const e = this.estadoCatalogo();
    return e.tipo === 'pronto' ? e.catalogo : null;
  });
  protected readonly catalogoPronto = computed(() => this.catalogo() !== null);
  protected readonly limitesAnos = computed(() => limitesDosAnos(this.catalogo()?.anos ?? []));
  private readonly intervaloAplicado = computed<AppRangeValue>(
    () => this.filtros().anos ?? this.limitesAnos(),
  );

  protected readonly opcoesMunicipio = computed<AppSelectOption<number>[]>(() =>
    (this.catalogo()?.municipios ?? []).map((m) => ({ label: m.nome, value: m.codigo })),
  );
  protected readonly opcoesDependencia = computed<AppSelectOption<DependenciaDistorcao>[]>(() =>
    (this.catalogo()?.dependencias ?? DEPENDENCIAS_DISTORCAO).map((d) => ({ label: d, value: d })),
  );
  protected readonly opcoesLocalizacao = computed<AppSelectOption<LocalizacaoDistorcao>[]>(() =>
    (this.catalogo()?.localizacoes ?? LOCALIZACOES_DISTORCAO).map((l) => ({ label: l, value: l })),
  );
  protected readonly opcoesIndicador = computed<AppSelectOption<string>[]>(() =>
    (this.catalogo()?.indicadores ?? CATALOGO_INDICADORES_DISTORCAO).map((i) => ({
      label: i.rotulo,
      value: i.chave,
    })),
  );

  protected readonly erroItens = computed(() => erroItensComparacao(this.rascunho()));
  protected readonly resumoItens = computed(() => {
    const r = this.rascunho();
    const n = r.modo === 'municipios' ? r.municipios.length : r.dependencias.length;
    return this.textos.filtros.resumoItens(n);
  });
  protected readonly aplicarDesabilitado = computed(
    () => !this.catalogoPronto() || !comparacaoValida(this.rascunho()),
  );

  private readonly nomeMunicipio = (codigo: number | null) =>
    this.catalogo()?.municipios.find((m) => m.codigo === codigo)?.nome ?? null;

  protected readonly recorteFixo = computed(() =>
    descreverRecorteFixo(
      this.filtros(),
      this.nomeMunicipio(this.filtros().municipio),
      this.intervaloAplicado(),
    ),
  );
  protected readonly resumoFiltros = computed(() => {
    const modo = this.modos.find((m) => m.modo === this.filtros().modo)?.rotulo ?? '';
    return `${modo} · ${this.recorteFixo()}`;
  });

  protected readonly comparacao = computed(() => {
    const e = this.estado();
    return e.tipo === 'sucesso' ? e.comparacao : null;
  });
  protected readonly carregando = computed(() => this.estado().tipo === 'carregando');
  protected readonly ficticio = computed(
    () => !!this.catalogo()?.ficticio || !!this.comparacao()?.ficticio,
  );
  private readonly casas = computed(
    () => this.comparacao()?.metodologia.precisaoCasasDecimais ?? PRECISAO_PADRAO_DISTORCAO,
  );

  private readonly seriesGrafico = computed<SerieGraficoDistorcao[]>(() =>
    (this.comparacao()?.series ?? []).map((s, i) => ({
      nome: s.item.rotulo,
      cor: corDaSerie(i),
      pontos: s.pontos,
    })),
  );
  private readonly classificacao = computed(() => {
    const pontos = (this.comparacao()?.series ?? []).flatMap((s) => s.pontos);
    if (pontos.some(taxaDisponivel)) return 'com_taxas';
    return pontos.every((p) => p.estado === 'sem_registro') ? 'sem_registro' : 'sem_taxas';
  });

  protected readonly figura = computed(() => {
    const c = this.comparacao();
    if (!c || this.classificacao() !== 'com_taxas') return null;
    return montarFiguraDistorcao(
      this.seriesGrafico(),
      c.anos,
      `${c.indicador.rotuloCurto} · ${this.recorteFixo()}`,
      this.casas(),
    );
  });
  protected readonly mensagemGrafico = computed(() => {
    if (this.estadoCatalogo().tipo === 'erro') return this.textos.erroCatalogo;
    const e = this.estado();
    if (e.tipo === 'erro') return e.erro.mensagem;
    if (e.tipo === 'sucesso') {
      if (this.classificacao() === 'sem_registro') return this.textos.semRegistro;
      if (this.classificacao() === 'sem_taxas') return this.textos.semTaxas;
      return null;
    }
    return this.textos.inicial;
  });
  protected readonly erroGrafico = computed(
    () => this.estadoCatalogo().tipo === 'erro' || this.estado().tipo === 'erro',
  );
  protected readonly acaoGrafico = computed(() => {
    if (this.estadoCatalogo().tipo === 'erro') return 'Tentar novamente';
    const e = this.estado();
    return e.tipo === 'erro' && ERROS_RECUPERAVEIS.has(e.erro.codigo) ? 'Tentar novamente' : null;
  });
  protected readonly dicaGrafico = computed(() =>
    this.telaCompacta() ? TEXTOS_COMPARACAO.dicaGraficoToque : TEXTOS_COMPARACAO.dicaGrafico,
  );

  protected readonly resumoCartoes = computed(() => {
    const c = this.comparacao();
    return c ? montarResumoComparacaoDistorcao(c, this.casas()) : [];
  });
  protected readonly avisoResumo = computed(() => {
    const c = this.comparacao();
    return c ? this.textos.aviso(c.anos[0], c.anos[c.anos.length - 1]) : '';
  });
  protected readonly cartoesAno = computed(() => {
    const c = this.comparacao();
    if (!c) {
      return montarCartoesTaxasAnoVazios(
        this.intervaloAplicado(),
        this.estado().tipo === 'inicial' ? 'Aplique a comparação' : null,
      );
    }
    const referencia = c.series[0]?.item.rotulo ?? '';
    return montarCartoesTaxasAno(c.anos, this.seriesGrafico(), this.casas(), (i, ano) => {
      if (i === 0) return undefined;
      const diferenca = diferencaNoAno(c, i, ano, this.casas());
      return diferenca === null
        ? undefined
        : `${formatarPontosPercentuais(diferenca, this.casas())} em relação a ${referencia}`;
    });
  });
  protected readonly comoInterpretar = computed(
    () =>
      `${TEXTOS_DISTORCAO.comoInterpretar(
        this.comparacao()?.metodologia.definicao || TEXTOS_DISTORCAO.definicaoPadrao,
      )} Na comparação, a diferença é sempre em relação ao primeiro item e não há médias entre municípios.`,
  );
  protected readonly fonte = computed(
    () => this.comparacao()?.fonte ?? this.catalogo()?.fonte ?? null,
  );
  protected readonly regras = computed(() =>
    montarRegrasDistorcao(this.fonte(), this.comparacao()?.metodologia ?? null),
  );

  private readonly consulta = computed<ConsultaComparacaoDistorcao | null>(() => {
    const catalogo = this.catalogo();
    const f = this.filtros();
    if (!catalogo || !comparacaoValida(f)) return null;
    const [anoInicio, anoFim] = this.intervaloAplicado();
    return {
      modo: f.modo,
      itens: montarItensComparacao(f, catalogo.municipios),
      indicador: f.indicador,
      anoInicio,
      anoFim,
    };
  });

  constructor() {
    toObservable(computed(() => ({ consulta: this.consulta(), tentativa: this.tentativa() })))
      .pipe(
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
        switchMap(({ consulta }) =>
          consulta ? this.carregar(consulta) : of<EstadoComparacao>({ tipo: 'inicial' }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((estado) => this.estado.set(estado));
  }

  ngOnInit(): void {
    this.carregarCatalogo();
  }

  protected carregarCatalogo(): void {
    this.estadoCatalogo.set({ tipo: 'carregando' });
    this.facade
      .listarFiltros()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (catalogo) => this.estadoCatalogo.set({ tipo: 'pronto', catalogo }),
        error: () => this.estadoCatalogo.set({ tipo: 'erro' }),
      });
  }

  /** Trocar de modo limpa os itens escolhidos (um modo por vez). */
  protected escolherModo(modo: ModoComparacaoDistorcao): void {
    this.rascunho.update((r) =>
      r.modo === modo ? r : { ...r, modo, municipios: [], dependencias: [] },
    );
  }

  protected alterar(parcial: Partial<FiltrosComparacaoDistorcao>): void {
    this.rascunho.update((r) => ({ ...r, ...parcial }));
  }

  protected onAnosChange(anos: AppRangeValue): void {
    const [min, max] = this.limitesAnos();
    this.alterar({ anos: anos[0] === min && anos[1] === max ? null : anos });
  }

  protected aplicar(): void {
    if (this.aplicarDesabilitado()) return;
    this.filtros.set(this.rascunho());
  }

  protected limpar(): void {
    this.rascunho.set(FILTROS_COMPARACAO_DISTORCAO_PADRAO);
    this.filtros.set(FILTROS_COMPARACAO_DISTORCAO_PADRAO);
  }

  protected reiniciarRascunho(): void {
    this.rascunho.set(this.filtros());
  }

  protected tentarNovamente(): void {
    if (this.estadoCatalogo().tipo === 'erro') {
      this.carregarCatalogo();
      return;
    }
    this.tentativa.update((n) => n + 1);
  }

  private carregar(consulta: ConsultaComparacaoDistorcao): Observable<EstadoComparacao> {
    return this.facade.obterComparacao(consulta).pipe(
      map((comparacao): EstadoComparacao => ({ tipo: 'sucesso', comparacao })),
      catchError((erro: ErroComparacaoMunicipioModel) =>
        of<EstadoComparacao>({ tipo: 'erro', erro }),
      ),
      startWith<EstadoComparacao>({ tipo: 'carregando' }),
    );
  }
}
