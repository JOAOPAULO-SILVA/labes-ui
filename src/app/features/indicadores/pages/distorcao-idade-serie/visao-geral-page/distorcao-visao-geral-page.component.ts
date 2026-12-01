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
import { AppSelectComponent } from '../../../../../shared/ui/select/app-select.component';
import { AppSelectOption } from '../../../../../shared/ui/select/app-select.types';
import { AbasAnaliseTemporalComponent } from '../../../components/abas-analise-temporal/abas-analise-temporal.component';
import { AvisoDadosFicticiosComponent } from '../../../components/aviso-dados-ficticios/aviso-dados-ficticios.component';
import { ComparacaoGraficoComponent } from '../../../components/comparacao-grafico/comparacao-grafico.component';
import { ComparacaoResumoComponent } from '../../../components/comparacao-resumo/comparacao-resumo.component';
import { FiltrosAnaliseComponent } from '../../../components/filtros-analise/filtros-analise.component';
import { PaginaCabecalhoComponent } from '../../../components/pagina-cabecalho/pagina-cabecalho.component';
import { DistorcaoIdadeSerieFacade } from '../../../facades/distorcao-idade-serie.facade';
import {
  ANOS_DISTORCAO_PADRAO,
  CatalogoDistorcaoModel,
  DEPENDENCIAS_DISTORCAO,
  DependenciaDistorcao,
  LOCALIZACOES_DISTORCAO,
  LocalizacaoDistorcao,
  RecorteVisaoGeralDistorcaoModel,
  VisaoGeralDistorcaoModel,
} from '../../../models/distorcao-idade-serie.models';
import { ErroComparacaoMunicipioModel } from '../../../models/infraestrutura.models';
import { PRECISAO_PADRAO_DISTORCAO } from '../../../utils/distorcao-idade-serie';
import { injectTelaCompacta } from '../../../utils/tela-compacta';
import {
  ABAS_DISTORCAO,
  ROTULO_NAVEGACAO_DISTORCAO,
  TEXTOS_DISTORCAO,
  montarRegrasDistorcao,
} from '../distorcao-telas';
import {
  FILTROS_VISAO_GERAL_DISTORCAO_PADRAO,
  FiltrosVisaoGeralDistorcao,
  TEXTOS_VISAO_GERAL_DISTORCAO,
  classificarVisaoGeral,
  descreverFonteVisaoGeral,
  montarCartoesVisaoGeral,
  montarCartoesVisaoGeralVazios,
  montarFiguraVisaoGeral,
  montarTabelaVisaoGeral,
  resumoFiltrosVisaoGeral,
} from './visao-geral-distorcao';

type EstadoCatalogo =
  | { tipo: 'carregando' }
  | { tipo: 'erro' }
  | { tipo: 'pronto'; catalogo: CatalogoDistorcaoModel };

type EstadoVisao =
  | { tipo: 'inicial' }
  | { tipo: 'carregando' }
  | { tipo: 'erro'; erro: ErroComparacaoMunicipioModel }
  | { tipo: 'sucesso'; visao: VisaoGeralDistorcaoModel };

interface Consulta {
  municipio: number;
  recorte: RecorteVisaoGeralDistorcaoModel;
}

/** Erros em que tentar de novo pode resolver. */
const ERROS_RECUPERAVEIS = new Set([
  'internal_error',
  'warehouse_unavailable',
  'source_data_inconsistent',
  'network_error',
  'validation_error',
]);

/**
 * FE18 — situação da distorção idade-série de um município no ano, dependência e
 * localização escolhidos, com as taxas oficiais da BE16: quatro cartões das etapas,
 * gráfico de barras das etapas e séries e tabela. Os filtros só valem depois de "Aplicar".
 */
@Component({
  selector: 'app-distorcao-visao-geral-page',
  standalone: true,
  imports: [
    FormsModule,
    AppButtonComponent,
    AppSelectComponent,
    AbasAnaliseTemporalComponent,
    AvisoDadosFicticiosComponent,
    ComparacaoGraficoComponent,
    ComparacaoResumoComponent,
    FiltrosAnaliseComponent,
    PaginaCabecalhoComponent,
  ],
  templateUrl: './distorcao-visao-geral-page.component.html',
  styleUrls: [
    '../../infraestrutura/analise-temporal-page/analise-temporal-page.component.scss',
    '../analise-temporal-page/distorcao-analise-temporal-page.component.scss',
    './distorcao-visao-geral-page.component.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DistorcaoVisaoGeralPageComponent implements OnInit {
  private readonly facade = inject(DistorcaoIdadeSerieFacade);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly textos = TEXTOS_VISAO_GERAL_DISTORCAO;
  protected readonly abas = ABAS_DISTORCAO;
  protected readonly rotuloNavegacao = ROTULO_NAVEGACAO_DISTORCAO;
  protected readonly telaCompacta = injectTelaCompacta();

  protected readonly estadoCatalogo = signal<EstadoCatalogo>({ tipo: 'carregando' });
  /** Filtros aplicados (consultados). */
  protected readonly filtros = signal<FiltrosVisaoGeralDistorcao>(
    FILTROS_VISAO_GERAL_DISTORCAO_PADRAO,
  );
  /** Filtros em edição; viram consulta só em "Aplicar". */
  protected readonly rascunho = signal<FiltrosVisaoGeralDistorcao>(
    FILTROS_VISAO_GERAL_DISTORCAO_PADRAO,
  );
  protected readonly estado = signal<EstadoVisao>({ tipo: 'inicial' });
  /** Incrementado por "Tentar novamente" para repetir a mesma consulta. */
  private readonly tentativa = signal(0);

  protected readonly catalogo = computed(() => {
    const e = this.estadoCatalogo();
    return e.tipo === 'pronto' ? e.catalogo : null;
  });
  protected readonly catalogoPronto = computed(() => this.catalogo() !== null);
  private readonly anosDisponiveis = computed(() => {
    const anos = this.catalogo()?.anos ?? [];
    return anos.length ? anos : ANOS_DISTORCAO_PADRAO;
  });
  /** Padrão do filtro "Ano" (REQ08 §1.2): o último ano disponível. */
  protected readonly ultimoAno = computed(() => {
    const anos = this.anosDisponiveis();
    return anos[anos.length - 1];
  });
  private readonly anoAplicado = computed(() => this.filtros().ano ?? this.ultimoAno());

  protected readonly opcoesMunicipio = computed<AppSelectOption<number>[]>(() =>
    (this.catalogo()?.municipios ?? []).map((m) => ({ label: m.nome, value: m.codigo })),
  );
  protected readonly opcoesDependencia = computed<AppSelectOption<DependenciaDistorcao>[]>(() =>
    (this.catalogo()?.dependencias ?? DEPENDENCIAS_DISTORCAO).map((d) => ({ label: d, value: d })),
  );
  protected readonly opcoesLocalizacao = computed<AppSelectOption<LocalizacaoDistorcao>[]>(() =>
    (this.catalogo()?.localizacoes ?? LOCALIZACOES_DISTORCAO).map((l) => ({ label: l, value: l })),
  );
  /** Anos do mais recente ao mais antigo. */
  protected readonly opcoesAno = computed<AppSelectOption<number>[]>(() =>
    [...this.anosDisponiveis()].reverse().map((a) => ({ label: String(a), value: a })),
  );

  protected readonly aplicarDesabilitado = computed(
    () => !this.catalogoPronto() || this.rascunho().municipio === null,
  );

  protected readonly visao = computed(() => {
    const e = this.estado();
    return e.tipo === 'sucesso' ? e.visao : null;
  });
  protected readonly carregando = computed(() => this.estado().tipo === 'carregando');
  /** Valores simulados nunca aparecem como oficiais (REQ08 §2.2). */
  protected readonly ficticio = computed(
    () => !!this.catalogo()?.ficticio || !!this.visao()?.ficticio,
  );
  private readonly casas = computed(
    () => this.visao()?.metodologia.precisaoCasasDecimais ?? PRECISAO_PADRAO_DISTORCAO,
  );

  private readonly nomeMunicipio = computed(() => {
    const visao = this.visao();
    if (visao) return visao.municipio.nome;
    const codigo = this.filtros().municipio;
    return this.catalogo()?.municipios.find((m) => m.codigo === codigo)?.nome ?? null;
  });

  protected readonly resumoFiltros = computed(() =>
    resumoFiltrosVisaoGeral(
      this.filtros(),
      this.filtros().municipio === null ? null : this.nomeMunicipio(),
      this.ultimoAno(),
    ),
  );

  private readonly classificacao = computed(() => {
    const visao = this.visao();
    return visao ? classificarVisaoGeral(visao.taxas) : null;
  });

  protected readonly tituloGrafico = computed(() => {
    const visao = this.visao();
    return visao
      ? `${this.textos.tituloGrafico} — ${visao.municipio.nome} · ${visao.ano}`
      : this.textos.tituloGrafico;
  });

  protected readonly figura = computed(() => {
    const visao = this.visao();
    if (!visao || this.classificacao() !== 'com_taxas') return null;
    return montarFiguraVisaoGeral(visao, this.casas());
  });
  protected readonly alturaGrafico = computed(() => (this.telaCompacta() ? '600px' : '560px'));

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
    this.telaCompacta() ? this.textos.dicaGraficoToque : this.textos.dicaGrafico,
  );

  protected readonly resumoItens = computed(() => {
    const visao = this.visao();
    if (visao) return montarCartoesVisaoGeral(visao, this.casas());
    const descricao = this.estado().tipo === 'inicial' ? this.textos.resumo.selecione : undefined;
    return montarCartoesVisaoGeralVazios(this.anoAplicado(), descricao);
  });
  protected readonly avisoResumo = computed(() => {
    const visao = this.visao();
    if (!visao || this.classificacao() === 'sem_registro') return '';
    return this.textos.resumo.aviso(
      visao.ano,
      visao.municipio.nome,
      visao.dependencia,
      visao.localizacao,
    );
  });

  /** A tabela aparece quando há algum registro (com ou sem taxa) para o recorte. */
  protected readonly tabela = computed(() => {
    const visao = this.visao();
    if (!visao || this.classificacao() === 'sem_registro') return null;
    return {
      legenda: `${visao.municipio.nome} · ${visao.ano} · Dependência ${visao.dependencia} · Localização ${visao.localizacao}`,
      grupos: montarTabelaVisaoGeral(visao, this.casas()),
    };
  });

  protected readonly fonte = computed(() => this.visao()?.fonte ?? this.catalogo()?.fonte ?? null);
  protected readonly descricaoFonte = computed(() => {
    const fonte = this.fonte();
    if (!fonte) return null;
    return descreverFonteVisaoGeral(fonte, this.visao()?.ano ?? this.anoAplicado());
  });
  protected readonly comoInterpretar = computed(() =>
    TEXTOS_DISTORCAO.comoInterpretar(
      this.visao()?.metodologia.definicao || TEXTOS_DISTORCAO.definicaoPadrao,
    ),
  );
  protected readonly regras = computed(() =>
    montarRegrasDistorcao(this.fonte(), this.visao()?.metodologia ?? null),
  );

  /** Município e recorte da consulta; só muda quando algum valor de fato muda. */
  private readonly consulta = computed<Consulta | null>(() => {
    if (!this.catalogoPronto()) return null;
    const f = this.filtros();
    if (f.municipio === null) return null;
    return {
      municipio: f.municipio,
      recorte: { ano: this.anoAplicado(), dependencia: f.dependencia, localizacao: f.localizacao },
    };
  });

  constructor() {
    toObservable(computed(() => ({ consulta: this.consulta(), tentativa: this.tentativa() })))
      .pipe(
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
        switchMap(({ consulta }) =>
          consulta ? this.carregarVisao(consulta) : of<EstadoVisao>({ tipo: 'inicial' }),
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
      .listarFiltrosVisaoGeral()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (catalogo) => this.estadoCatalogo.set({ tipo: 'pronto', catalogo }),
        error: () => this.estadoCatalogo.set({ tipo: 'erro' }),
      });
  }

  protected alterar(parcial: Partial<FiltrosVisaoGeralDistorcao>): void {
    this.rascunho.update((r) => ({ ...r, ...parcial }));
  }

  /** O último ano é o padrão; guardá-lo como nulo mantém o padrão se o catálogo mudar. */
  protected onAnoChange(ano: number | null): void {
    this.alterar({ ano: ano === null || ano === this.ultimoAno() ? null : ano });
  }

  protected aplicar(): void {
    if (this.aplicarDesabilitado()) return;
    this.filtros.set(this.rascunho());
  }

  /** "Limpar": volta aos filtros padrão e ao estado inicial. */
  protected limpar(): void {
    this.rascunho.set(FILTROS_VISAO_GERAL_DISTORCAO_PADRAO);
    this.filtros.set(FILTROS_VISAO_GERAL_DISTORCAO_PADRAO);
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

  private carregarVisao({ municipio, recorte }: Consulta): Observable<EstadoVisao> {
    return this.facade.obterVisaoGeral(municipio, recorte).pipe(
      map((visao): EstadoVisao => ({ tipo: 'sucesso', visao })),
      catchError((erro: ErroComparacaoMunicipioModel) => of<EstadoVisao>({ tipo: 'erro', erro })),
      startWith<EstadoVisao>({ tipo: 'carregando' }),
    );
  }
}
