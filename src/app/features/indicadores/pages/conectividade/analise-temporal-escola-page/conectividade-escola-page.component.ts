import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Observable, catchError, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';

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
import { ConectividadeTemporalFacade } from '../../../facades/conectividade-temporal.facade';
import {
  ItemResumoComparacaoModel,
  TEXTOS_COMPARACAO,
} from '../../../mappers/comparacao-grafico.mapper';
import { MINIMO_ANOS_BE24_ESCOLA } from '../../../models/conectividade-temporal.contrato';
import {
  CHAVES_METRICAS_CONECTIVIDADE,
  ComparacaoEscolaConectividadeModel,
  METRICAS_CONECTIVIDADE,
  RecorteConectividadeModel,
} from '../../../models/conectividade-temporal.models';
import {
  ErroComparacaoMunicipioModel,
  EscolaBuscaModel,
  REDES_ENSINO,
  RedeEnsinoModel,
} from '../../../models/infraestrutura.models';
import { injectTelaCompacta } from '../../../utils/tela-compacta';
import {
  ANOS_PADRAO,
  anosDisponiveisDoCatalogo,
  intervaloAnos,
} from '../../infraestrutura/analise-temporal-page/filtros-escola';
import {
  ABAS_CONECTIVIDADE,
  OPCOES_PIBID,
  OpcaoPibid,
  TEXTOS_CONECTIVIDADE_TEMPORAL,
  descreverSituacaoEscola,
  metricaDe,
  montarFiguraEscolaConectividade,
  montarLinhasEscola,
  montarResumoEscolaConectividade,
  pibidDaOpcao,
  rotuloPibid,
  temDadosEscola,
} from '../analise-temporal-conectividade';

/** Filtros da aba; `null` = padrão. `rede` e `pibid` recortam só as escolas de referência. */
export interface FiltrosEscolaConectividade {
  escola: number | null;
  dependenciaEscola: string | null;
  municipio: string | null;
  rede: RedeEnsinoModel | null;
  pibid: OpcaoPibid | null;
  anos: AppRangeValue | null;
  metricas: string[];
}

const FILTROS_PADRAO: FiltrosEscolaConectividade = {
  escola: null,
  dependenciaEscola: null,
  municipio: null,
  rede: null,
  pibid: null,
  anos: null,
  metricas: [...CHAVES_METRICAS_CONECTIVIDADE],
};

type EstadoComparacao =
  | { tipo: 'inicial' }
  | { tipo: 'carregando' }
  | { tipo: 'erro'; erro: ErroComparacaoMunicipioModel }
  | { tipo: 'sucesso'; comparacao: ComparacaoEscolaConectividadeModel };

type EstadoCatalogo = 'carregando' | 'pronto' | 'erro';

interface Consulta {
  escola: number;
  recorte: RecorteConectividadeModel;
}

const ERROS_RECUPERAVEIS = new Set([
  'internal_error',
  'warehouse_unavailable',
  'source_data_inconsistent',
  'network_error',
]);

const ordenar = (valores: Iterable<string>): string[] =>
  [...new Set(valores)].sort((a, b) => a.localeCompare(b, 'pt-BR'));

/**
 * Aba "Análise por Escola" de conectividade (FE29) sobre a BE24: cada métrica da escola, ano a
 * ano, ao lado das demais escolas do mesmo município (sem a escola), no recorte de rede, PIBID,
 * anos e métricas escolhido. Em tela larga os filtros valem na hora; no celular, em "Aplicar".
 */
@Component({
  selector: 'app-conectividade-escola-page',
  standalone: true,
  imports: [
    FormsModule,
    AppMultiSelectComponent,
    AppRangeSliderComponent,
    AppSelectComponent,
    AbasAnaliseTemporalComponent,
    AvisoDadosFicticiosComponent,
    ComparacaoGraficoComponent,
    ComparacaoResumoComponent,
    FiltrosAnaliseComponent,
    PaginaCabecalhoComponent,
  ],
  templateUrl: './conectividade-escola-page.component.html',
  styleUrls: [
    '../../infraestrutura/analise-temporal-page/analise-temporal-page.component.scss',
    '../../distorcao-idade-serie/visao-geral-page/distorcao-visao-geral-page.component.scss',
    '../analise-temporal-conectividade.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConectividadeEscolaPageComponent implements OnInit {
  private readonly facade = inject(ConectividadeTemporalFacade);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly abas = ABAS_CONECTIVIDADE;
  protected readonly textos = TEXTOS_CONECTIVIDADE_TEMPORAL;
  protected readonly t = TEXTOS_CONECTIVIDADE_TEMPORAL.escola;
  protected readonly avisoFicticio = this.facade.ficticia
    ? TEXTOS_CONECTIVIDADE_TEMPORAL.avisoFicticio
    : null;
  protected readonly minimoAnos = MINIMO_ANOS_BE24_ESCOLA;
  protected readonly telaCompacta = injectTelaCompacta();

  protected readonly escolas = signal<EscolaBuscaModel[]>([]);
  protected readonly catalogo = signal<EstadoCatalogo>('carregando');
  protected readonly anosDisponiveis = signal<readonly number[]>([]);

  protected readonly filtros = signal<FiltrosEscolaConectividade>(FILTROS_PADRAO);
  protected readonly rascunho = signal<FiltrosEscolaConectividade>(FILTROS_PADRAO);
  protected readonly estado = signal<EstadoComparacao>({ tipo: 'inicial' });

  protected readonly metricaEscolhida = signal<string | null>(null);
  protected readonly anoEscolhido = signal<number | null>(null);

  protected readonly limitesAnos = computed(() => intervaloAnos(this.anosDisponiveis()));

  private readonly escolasFiltradas = computed(() => {
    const { municipio, dependenciaEscola } = this.rascunho();
    return this.escolas().filter(
      (e) =>
        (!municipio || e.municipio === municipio) &&
        (!dependenciaEscola || e.dependencia === dependenciaEscola),
    );
  });
  protected readonly opcoesEscola = computed<AppSelectOption<number>[]>(() =>
    this.escolasFiltradas().map((e) => ({
      label: e.nome,
      value: e.co_entidade,
      description: `${e.municipio ?? 'Município não informado'} · INEP ${e.co_entidade}`,
    })),
  );
  protected readonly opcoesMunicipio = computed<AppSelectOption<string>[]>(() =>
    ordenar(this.escolas().flatMap((e) => (e.municipio ? [e.municipio] : []))).map((m) => ({
      label: m,
      value: m,
    })),
  );
  protected readonly opcoesDependenciaEscola = computed<AppSelectOption<string>[]>(() =>
    ordenar(this.escolas().flatMap((e) => (e.dependencia ? [e.dependencia] : []))).map((d) => ({
      label: d,
      value: d,
    })),
  );
  protected readonly opcoesRede: AppSelectOption<RedeEnsinoModel>[] = REDES_ENSINO.map((r) => ({
    label: r,
    value: r,
  }));
  protected readonly opcoesPibid = OPCOES_PIBID;
  protected readonly opcoesMetricas: AppSelectOption<string>[] = METRICAS_CONECTIVIDADE.map(
    (m) => ({
      label: m.label,
      value: m.chave,
    }),
  );
  protected readonly resumoMetricas = computed(() =>
    this.textos.filtros.metricasResumo(
      this.rascunho().metricas.length,
      CHAVES_METRICAS_CONECTIVIDADE.length,
    ),
  );
  protected readonly erroMetricas = computed(() =>
    this.rascunho().metricas.length === 0 ? this.textos.filtros.metricasErro : '',
  );
  protected readonly aplicarDesabilitado = computed(() => !!this.erroMetricas());

  protected readonly escolaSelecionada = computed(
    () => this.escolas().find((e) => e.co_entidade === this.filtros().escola) ?? null,
  );

  protected readonly resumoFiltros = computed(() => {
    const f = this.filtros();
    const [inicio, fim] = f.anos ?? this.limitesAnos();
    return [
      this.escolaSelecionada()?.nome ?? 'Selecione uma escola',
      `${inicio}–${fim}`,
      `Referência: ${f.rede ?? 'todas as redes'}`,
      rotuloPibid(pibidDaOpcao(f.pibid)),
      this.textos.filtros.metricasResumo(f.metricas.length, CHAVES_METRICAS_CONECTIVIDADE.length),
    ].join(' · ');
  });

  protected readonly carregando = computed(() => this.estado().tipo === 'carregando');
  protected readonly dicaGrafico = computed(() =>
    this.telaCompacta() ? TEXTOS_COMPARACAO.dicaGraficoToque : TEXTOS_COMPARACAO.dicaGrafico,
  );

  private readonly metricasAplicadas = computed(() => {
    const e = this.estado();
    return e.tipo === 'sucesso' ? e.comparacao.recorte.indicadores : this.filtros().metricas;
  });
  protected readonly opcoesMetricaGrafico = computed<AppSelectOption<string>[]>(() =>
    this.metricasAplicadas().map((chave) => ({ label: metricaDe(chave).label, value: chave })),
  );
  protected readonly metricaGrafico = computed(() => {
    const escolhida = this.metricaEscolhida();
    const aplicadas = this.metricasAplicadas();
    return escolhida && aplicadas.includes(escolhida) ? escolhida : (aplicadas[0] ?? null);
  });
  protected readonly tituloGrafico = computed(() => {
    const chave = this.metricaGrafico();
    return chave
      ? `${metricaDe(chave).label}: escola × demais escolas do município`
      : 'Escola × demais escolas do município';
  });

  private readonly serie = computed(() => {
    const e = this.estado();
    return e.tipo === 'sucesso' ? e.comparacao.serie : [];
  });

  protected readonly figura = computed(() => {
    const chave = this.metricaGrafico();
    const serie = this.serie();
    return chave && temDadosEscola(serie, chave)
      ? montarFiguraEscolaConectividade(serie, chave)
      : null;
  });

  protected readonly mensagemGrafico = computed(() => {
    const e = this.estado();
    if (this.catalogo() === 'erro') return 'Não foi possível carregar a lista de escolas.';
    if (e.tipo === 'erro') return e.erro.mensagem;
    if (e.tipo === 'sucesso') return this.figura() ? null : this.t.semDados;
    return e.tipo === 'inicial' ? this.t.inicial : null;
  });
  protected readonly erroGrafico = computed(
    () => this.catalogo() === 'erro' || this.estado().tipo === 'erro',
  );
  protected readonly acaoGrafico = computed(() => {
    const e = this.estado();
    if (this.catalogo() === 'erro') return 'Tentar novamente';
    return e.tipo === 'erro' && ERROS_RECUPERAVEIS.has(e.erro.codigo) ? 'Tentar novamente' : null;
  });

  /** Ponto do ano da tabela e dos cartões; `null` = o último ano do intervalo. */
  private readonly pontoSelecionado = computed(() => {
    const serie = this.serie();
    const ano = this.anoEscolhido();
    return serie.find((p) => p.ano === ano) ?? serie.at(-1) ?? null;
  });

  protected readonly resumoItens = computed<ItemResumoComparacaoModel[]>(() =>
    montarResumoEscolaConectividade(this.pontoSelecionado(), this.metricaGrafico()),
  );
  protected readonly avisoResumo = computed(() => {
    const ponto = this.pontoSelecionado();
    const chave = this.metricaGrafico();
    return ponto && chave ? `${metricaDe(chave).label} em ${ponto.ano}.` : '';
  });
  protected readonly situacaoAno = computed(() =>
    descreverSituacaoEscola(this.pontoSelecionado() ?? undefined),
  );

  protected readonly opcoesAnoTabela = computed<AppSelectOption<number>[]>(() =>
    this.serie().map((p) => ({ label: String(p.ano), value: p.ano })),
  );
  protected readonly tabela = computed(() => {
    const ponto = this.pontoSelecionado();
    if (!ponto) return null;
    return {
      ano: ponto.ano,
      titulo: this.t.tituloTabela(ponto.ano),
      municipio: ponto.municipioReferencia?.nome ?? null,
      linhas: montarLinhasEscola(ponto, this.metricasAplicadas()),
    };
  });

  private readonly consulta = computed<Consulta | null>(() => {
    if (this.catalogo() !== 'pronto') return null;
    const f = this.filtros();
    if (f.escola === null || f.metricas.length === 0) return null;
    const [ano_inicio, ano_fim] = f.anos ?? this.limitesAnos();
    return {
      escola: f.escola,
      recorte: {
        rede_ensino: f.rede ? [f.rede] : [],
        pibid: pibidDaOpcao(f.pibid),
        ano_inicio,
        ano_fim,
        indicadores: CHAVES_METRICAS_CONECTIVIDADE.filter((m) => f.metricas.includes(m)),
      },
    };
  });

  private readonly tentativa = signal(0);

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
    this.catalogo.set('carregando');
    this.facade
      .listarEscolasParaBusca()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (escolas) => {
          this.escolas.set(escolas);
          this.facade
            .listarFiltros()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((filtros) => {
              this.anosDisponiveis.set(anosDisponiveisDoCatalogo(filtros.anos, ANOS_PADRAO));
              this.catalogo.set('pronto');
            });
        },
        error: () => this.catalogo.set('erro'),
      });
  }

  /** Mudança num campo: a escola que deixou de passar nos filtros é desmarcada (REQ07). */
  protected alterar(parcial: Partial<FiltrosEscolaConectividade>): void {
    this.rascunho.update((r) => {
      const novo = { ...r, ...parcial };
      const escola = this.escolas().find((e) => e.co_entidade === novo.escola);
      const passa =
        !!escola &&
        (!novo.municipio || escola.municipio === novo.municipio) &&
        (!novo.dependenciaEscola || escola.dependencia === novo.dependenciaEscola);
      return passa || novo.escola === null ? novo : { ...novo, escola: null };
    });
    if (!this.telaCompacta()) this.aplicarRascunho();
  }

  /** Escolher a escola leva o município e a rede dela para os filtros (referência da mesma rede). */
  protected onEscolaChange(coEntidade: number | null): void {
    const escola = this.escolas().find((e) => e.co_entidade === coEntidade) ?? null;
    this.anoEscolhido.set(null);
    if (!escola) {
      this.alterar({ escola: null });
      return;
    }
    const rede = REDES_ENSINO.find((r) => r === escola.dependencia);
    this.alterar({
      escola: escola.co_entidade,
      municipio: escola.municipio ?? this.rascunho().municipio,
      ...(rede ? { rede } : {}),
    });
  }

  protected onAnosChange(anos: AppRangeValue): void {
    const [min, max] = this.limitesAnos();
    this.anoEscolhido.set(null);
    this.alterar({ anos: anos[0] === min && anos[1] === max ? null : anos });
  }

  protected aplicarRascunho(): void {
    if (this.aplicarDesabilitado()) return;
    this.filtros.set(this.rascunho());
  }

  protected reiniciarRascunho(): void {
    this.rascunho.set(this.filtros());
  }

  protected tentarNovamente(): void {
    if (this.catalogo() === 'erro') {
      this.carregarCatalogo();
      return;
    }
    this.tentativa.update((n) => n + 1);
  }

  private carregar({ escola, recorte }: Consulta): Observable<EstadoComparacao> {
    return this.facade.obterComparacaoEscola(escola, recorte).pipe(
      map((comparacao): EstadoComparacao => ({ tipo: 'sucesso', comparacao })),
      catchError((erro: ErroComparacaoMunicipioModel) =>
        of<EstadoComparacao>({ tipo: 'erro', erro }),
      ),
      startWith<EstadoComparacao>({ tipo: 'carregando' }),
    );
  }
}
