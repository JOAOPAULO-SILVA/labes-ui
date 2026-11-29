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
  DEPENDENCIAS_DISTORCAO,
  DependenciaDistorcao,
  LOCALIZACOES_DISTORCAO,
  LocalizacaoDistorcao,
  RecorteDistorcaoModel,
  SerieTemporalDistorcaoModel,
} from '../../../models/distorcao-idade-serie.models';
import { ErroComparacaoMunicipioModel } from '../../../models/infraestrutura.models';
import { PRECISAO_PADRAO_DISTORCAO } from '../../../utils/distorcao-idade-serie';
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
  FILTROS_ANALISE_TEMPORAL_DISTORCAO_PADRAO,
  FiltrosAnaliseTemporalDistorcao,
  TEXTOS_ANALISE_TEMPORAL_DISTORCAO,
  TOTAL_INDICADORES_DISTORCAO,
  classificarSeriesDistorcao,
  erroSelecaoIndicadores,
  montarResumoDistorcao,
  montarResumoDistorcaoVazio,
  resumoFiltrosDistorcao,
} from './analise-temporal-distorcao';

type EstadoCatalogo =
  | { tipo: 'carregando' }
  | { tipo: 'erro' }
  | { tipo: 'pronto'; catalogo: CatalogoDistorcaoModel };

type EstadoSerie =
  | { tipo: 'inicial' }
  | { tipo: 'carregando' }
  | { tipo: 'erro'; erro: ErroComparacaoMunicipioModel }
  | { tipo: 'sucesso'; serie: SerieTemporalDistorcaoModel };

interface Consulta {
  municipio: number;
  recorte: RecorteDistorcaoModel;
}

/** Erros em que tentar de novo pode resolver. */
const ERROS_RECUPERAVEIS = new Set([
  'internal_error',
  'warehouse_unavailable',
  'source_data_inconsistent',
  'network_error',
]);

/**
 * FE19 — evolução anual das taxas de distorção idade-série de um município (BE17), no
 * recorte de dependência, localização, etapas e anos escolhido. Mesmo layout da visão
 * Município da REQ07; os filtros só valem depois de "Aplicar".
 */
@Component({
  selector: 'app-distorcao-analise-temporal-page',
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
  templateUrl: './distorcao-analise-temporal-page.component.html',
  styleUrls: [
    '../../infraestrutura/analise-temporal-page/analise-temporal-page.component.scss',
    './distorcao-analise-temporal-page.component.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DistorcaoAnaliseTemporalPageComponent implements OnInit {
  private readonly facade = inject(DistorcaoIdadeSerieFacade);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly textos = TEXTOS_ANALISE_TEMPORAL_DISTORCAO;
  protected readonly abas = ABAS_DISTORCAO;
  protected readonly rotuloNavegacao = ROTULO_NAVEGACAO_DISTORCAO;
  protected readonly telaCompacta = injectTelaCompacta();

  protected readonly estadoCatalogo = signal<EstadoCatalogo>({ tipo: 'carregando' });
  /** Filtros aplicados (consultados). */
  protected readonly filtros = signal<FiltrosAnaliseTemporalDistorcao>(
    FILTROS_ANALISE_TEMPORAL_DISTORCAO_PADRAO,
  );
  /** Filtros em edição; viram consulta só em "Aplicar". */
  protected readonly rascunho = signal<FiltrosAnaliseTemporalDistorcao>(
    FILTROS_ANALISE_TEMPORAL_DISTORCAO_PADRAO,
  );
  protected readonly estado = signal<EstadoSerie>({ tipo: 'inicial' });
  /** Incrementado por "Tentar novamente" para repetir a mesma consulta. */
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
  protected readonly opcoesIndicadores = computed<AppSelectOption<string>[]>(() =>
    (this.catalogo()?.indicadores ?? CATALOGO_INDICADORES_DISTORCAO).map((i) => ({
      label: i.rotulo,
      value: i.chave,
    })),
  );
  protected readonly resumoIndicadores = computed(() =>
    this.textos.filtros.indicadoresResumo(
      this.rascunho().indicadores.length,
      TOTAL_INDICADORES_DISTORCAO,
    ),
  );
  protected readonly erroIndicadores = computed(() =>
    erroSelecaoIndicadores(this.rascunho().indicadores),
  );

  /** "Aplicar" exige catálogo, município e de 1 a 4 etapas ou séries. */
  protected readonly aplicarDesabilitado = computed(
    () =>
      !this.catalogoPronto() || this.rascunho().municipio === null || this.erroIndicadores() !== '',
  );

  protected readonly serie = computed(() => {
    const e = this.estado();
    return e.tipo === 'sucesso' ? e.serie : null;
  });
  protected readonly carregando = computed(() => this.estado().tipo === 'carregando');
  protected readonly ficticio = computed(
    () => !!this.catalogo()?.ficticio || !!this.serie()?.ficticio,
  );
  private readonly casas = computed(
    () => this.serie()?.metodologia.precisaoCasasDecimais ?? PRECISAO_PADRAO_DISTORCAO,
  );

  private readonly nomeMunicipio = computed(() => {
    const serie = this.serie();
    if (serie) return serie.municipio.nome;
    const codigo = this.filtros().municipio;
    return this.catalogo()?.municipios.find((m) => m.codigo === codigo)?.nome ?? null;
  });

  protected readonly resumoFiltros = computed(() =>
    resumoFiltrosDistorcao(
      this.filtros(),
      this.filtros().municipio === null ? null : this.nomeMunicipio(),
      this.limitesAnos(),
    ),
  );

  private readonly classificacao = computed(() => {
    const serie = this.serie();
    return serie ? classificarSeriesDistorcao(serie.series) : null;
  });

  private readonly seriesGrafico = computed<SerieGraficoDistorcao[]>(() =>
    (this.serie()?.series ?? []).map((s, i) => ({
      nome: s.indicador.rotuloCurto,
      cor: corDaSerie(i),
      pontos: s.pontos,
    })),
  );

  protected readonly figura = computed(() => {
    const serie = this.serie();
    if (!serie || this.classificacao() !== 'com_taxas') return null;
    const recorte = `${serie.municipio.nome} · ${serie.recorte.dependencia} · ${serie.recorte.localizacao}`;
    return montarFiguraDistorcao(this.seriesGrafico(), serie.anos, recorte, this.casas());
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

  protected readonly resumoItens = computed(() => {
    const serie = this.serie();
    if (serie) return montarResumoDistorcao(serie.series, this.casas());
    const descricao = this.estado().tipo === 'inicial' ? this.textos.resumo.selecione : undefined;
    return montarResumoDistorcaoVazio(this.filtros().indicadores, descricao);
  });
  protected readonly avisoResumo = computed(() => {
    const serie = this.serie();
    return serie ? this.textos.resumo.aviso(serie.recorte.anoInicio, serie.recorte.anoFim) : '';
  });

  protected readonly cartoesAno = computed(() => {
    const serie = this.serie();
    if (serie) return montarCartoesTaxasAno(serie.anos, this.seriesGrafico(), this.casas());
    return montarCartoesTaxasAnoVazios(
      this.intervaloAplicado(),
      this.estado().tipo === 'inicial' ? this.textos.resumo.selecione : null,
    );
  });
  protected readonly comoInterpretar = computed(() =>
    TEXTOS_DISTORCAO.comoInterpretar(
      this.serie()?.metodologia.definicao || TEXTOS_DISTORCAO.definicaoPadrao,
    ),
  );

  protected readonly fonte = computed(() => this.serie()?.fonte ?? this.catalogo()?.fonte ?? null);
  protected readonly regras = computed(() =>
    montarRegrasDistorcao(this.fonte(), this.serie()?.metodologia ?? null),
  );

  /** Município e recorte da consulta; só muda quando algum valor de fato muda. */
  private readonly consulta = computed<Consulta | null>(() => {
    if (!this.catalogoPronto()) return null;
    const f = this.filtros();
    if (f.municipio === null || erroSelecaoIndicadores(f.indicadores) !== '') return null;
    const [anoInicio, anoFim] = this.intervaloAplicado();
    return {
      municipio: f.municipio,
      recorte: {
        anoInicio,
        anoFim,
        dependencia: f.dependencia,
        localizacao: f.localizacao,
        indicadores: [...f.indicadores],
      },
    };
  });

  constructor() {
    toObservable(computed(() => ({ consulta: this.consulta(), tentativa: this.tentativa() })))
      .pipe(
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
        switchMap(({ consulta }) =>
          consulta ? this.carregarSerie(consulta) : of<EstadoSerie>({ tipo: 'inicial' }),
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

  protected alterar(parcial: Partial<FiltrosAnaliseTemporalDistorcao>): void {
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

  /** "Limpar": volta aos filtros padrão e ao estado inicial. */
  protected limpar(): void {
    this.rascunho.set(FILTROS_ANALISE_TEMPORAL_DISTORCAO_PADRAO);
    this.filtros.set(FILTROS_ANALISE_TEMPORAL_DISTORCAO_PADRAO);
  }

  /** Abrir a gaveta parte dos filtros aplicados; fechar sem aplicar descarta o rascunho. */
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

  private carregarSerie({ municipio, recorte }: Consulta): Observable<EstadoSerie> {
    return this.facade.obterSerieTemporal(municipio, recorte).pipe(
      map((serie): EstadoSerie => ({ tipo: 'sucesso', serie })),
      catchError((erro: ErroComparacaoMunicipioModel) => of<EstadoSerie>({ tipo: 'erro', erro })),
      startWith<EstadoSerie>({ tipo: 'carregando' }),
    );
  }
}
