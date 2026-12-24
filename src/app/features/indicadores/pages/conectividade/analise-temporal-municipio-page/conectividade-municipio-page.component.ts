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

import { AppButtonComponent } from '../../../../../shared/ui/button/app-button.component';
import { AppMultiSelectComponent } from '../../../../../shared/ui/multi-select/app-multi-select.component';
import { AppRangeSliderComponent } from '../../../../../shared/ui/range-slider/app-range-slider.component';
import { AppRangeValue } from '../../../../../shared/ui/range-slider/app-range-slider.types';
import { AppSelectComponent } from '../../../../../shared/ui/select/app-select.component';
import { AppSelectOption } from '../../../../../shared/ui/select/app-select.types';
import { AbasAnaliseTemporalComponent } from '../../../components/abas-analise-temporal/abas-analise-temporal.component';
import { AvisoDadosFicticiosComponent } from '../../../components/aviso-dados-ficticios/aviso-dados-ficticios.component';
import { CoberturaAnosComponent } from '../../../components/cobertura-anos/cobertura-anos.component';
import {
  ComparacaoGraficoComponent,
  ItemLegendaGrafico,
} from '../../../components/comparacao-grafico/comparacao-grafico.component';
import { ComparacaoResumoComponent } from '../../../components/comparacao-resumo/comparacao-resumo.component';
import { FiltrosAnaliseComponent } from '../../../components/filtros-analise/filtros-analise.component';
import { PaginaCabecalhoComponent } from '../../../components/pagina-cabecalho/pagina-cabecalho.component';
import { ConectividadeTemporalFacade } from '../../../facades/conectividade-temporal.facade';
import {
  ItemResumoComparacaoModel,
  TEXTOS_COMPARACAO,
} from '../../../mappers/comparacao-grafico.mapper';
import { montarCartoesAnoVazios } from '../../../mappers/visao-municipio.mapper';
import { MINIMO_ANOS_BE24_MUNICIPIO } from '../../../models/conectividade-temporal.contrato';
import {
  CHAVES_METRICAS_CONECTIVIDADE,
  METRICAS_CONECTIVIDADE,
  MunicipioConectividadeModel,
  RecorteConectividadeModel,
} from '../../../models/conectividade-temporal.models';
import {
  ErroComparacaoMunicipioModel,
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
  metricaDe,
  montarCartaoAnoConectividade,
  montarFiguraMunicipioConectividade,
  montarLinhasMunicipio,
  pibidDaOpcao,
  rotuloPibid,
  temDadosMunicipio,
} from '../analise-temporal-conectividade';

interface MunicipioOpcao {
  codigo: number;
  nome: string;
}

/** Filtros da aba; `null` = padrão ("Todas", "Com e sem PIBID", todos os anos). */
export interface FiltrosMunicipioConectividade {
  municipio: number | null;
  rede: RedeEnsinoModel | null;
  pibid: OpcaoPibid | null;
  anos: AppRangeValue | null;
  metricas: string[];
}

const FILTROS_PADRAO: FiltrosMunicipioConectividade = {
  municipio: null,
  rede: null,
  pibid: null,
  anos: null,
  metricas: [...CHAVES_METRICAS_CONECTIVIDADE],
};

type EstadoVisao =
  | { tipo: 'inicial' }
  | { tipo: 'carregando' }
  | { tipo: 'erro'; erro: ErroComparacaoMunicipioModel }
  | { tipo: 'sucesso'; visao: MunicipioConectividadeModel };

type EstadoCatalogo = 'carregando' | 'pronto' | 'erro';

interface Consulta {
  municipio: MunicipioOpcao;
  recorte: RecorteConectividadeModel;
}

const ERROS_RECUPERAVEIS = new Set([
  'internal_error',
  'warehouse_unavailable',
  'source_data_inconsistent',
  'network_error',
]);

const LEGENDA: readonly ItemLegendaGrafico[] = [
  { rotulo: 'Escolas do município', marca: 'escola' },
];

/**
 * Aba "Análise por Município" de conectividade (FE30) sobre a BE24: a evolução de cada métrica
 * nas escolas de um município, no recorte de rede, PIBID, anos e métricas escolhido. Cada
 * métrica aparece no seu tipo (percentual, distribuição ou equipamentos); não há índice.
 * Os filtros só valem depois de "Aplicar", como na infraestrutura.
 */
@Component({
  selector: 'app-conectividade-municipio-page',
  standalone: true,
  imports: [
    FormsModule,
    AppButtonComponent,
    AppMultiSelectComponent,
    AppRangeSliderComponent,
    AppSelectComponent,
    AbasAnaliseTemporalComponent,
    AvisoDadosFicticiosComponent,
    CoberturaAnosComponent,
    ComparacaoGraficoComponent,
    ComparacaoResumoComponent,
    FiltrosAnaliseComponent,
    PaginaCabecalhoComponent,
  ],
  templateUrl: './conectividade-municipio-page.component.html',
  styleUrls: [
    '../../infraestrutura/analise-temporal-page/analise-temporal-page.component.scss',
    '../../distorcao-idade-serie/visao-geral-page/distorcao-visao-geral-page.component.scss',
    '../analise-temporal-conectividade.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConectividadeMunicipioPageComponent implements OnInit {
  private readonly facade = inject(ConectividadeTemporalFacade);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly abas = ABAS_CONECTIVIDADE;
  protected readonly textos = TEXTOS_CONECTIVIDADE_TEMPORAL;
  protected readonly t = TEXTOS_CONECTIVIDADE_TEMPORAL.municipio;
  protected readonly avisoFicticio = this.facade.ficticia
    ? TEXTOS_CONECTIVIDADE_TEMPORAL.avisoFicticio
    : null;
  protected readonly legenda = LEGENDA;
  protected readonly minimoAnos = MINIMO_ANOS_BE24_MUNICIPIO;
  protected readonly telaCompacta = injectTelaCompacta();

  protected readonly municipios = signal<MunicipioOpcao[]>([]);
  protected readonly catalogo = signal<EstadoCatalogo>('carregando');
  protected readonly anosDisponiveis = signal<readonly number[]>([]);

  protected readonly filtros = signal<FiltrosMunicipioConectividade>(FILTROS_PADRAO);
  protected readonly rascunho = signal<FiltrosMunicipioConectividade>(FILTROS_PADRAO);
  protected readonly estado = signal<EstadoVisao>({ tipo: 'inicial' });

  /** Métrica do gráfico e ano da tabela; `null` = a primeira métrica e o último ano. */
  protected readonly metricaEscolhida = signal<string | null>(null);
  protected readonly anoEscolhido = signal<number | null>(null);

  protected readonly limitesAnos = computed(() => intervaloAnos(this.anosDisponiveis()));
  private readonly intervaloAplicado = computed<AppRangeValue>(
    () => this.filtros().anos ?? this.limitesAnos(),
  );

  protected readonly opcoesMunicipio = computed<AppSelectOption<number>[]>(() =>
    this.municipios().map((m) => ({ label: m.nome, value: m.codigo })),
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
  protected readonly aplicarDesabilitado = computed(() => {
    const r = this.rascunho();
    return this.catalogo() !== 'pronto' || r.municipio === null || r.metricas.length === 0;
  });

  private readonly municipioAplicado = computed(
    () => this.municipios().find((m) => m.codigo === this.filtros().municipio) ?? null,
  );

  protected readonly resumoFiltros = computed(() => {
    const f = this.filtros();
    const [inicio, fim] = this.intervaloAplicado();
    return [
      this.municipioAplicado()?.nome ?? 'Selecione um município',
      `${inicio}–${fim}`,
      f.rede ?? 'Todas as redes',
      rotuloPibid(pibidDaOpcao(f.pibid)),
      this.textos.filtros.metricasResumo(f.metricas.length, CHAVES_METRICAS_CONECTIVIDADE.length),
    ].join(' · ');
  });

  protected readonly carregando = computed(() => this.estado().tipo === 'carregando');
  protected readonly dicaGrafico = computed(() =>
    this.telaCompacta() ? TEXTOS_COMPARACAO.dicaGraficoToque : TEXTOS_COMPARACAO.dicaGrafico,
  );

  /** Métricas da consulta aplicada, na ordem do catálogo. */
  private readonly metricasAplicadas = computed(() => {
    const e = this.estado();
    return e.tipo === 'sucesso' ? e.visao.recorte.indicadores : this.filtros().metricas;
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
    return chave ? `${metricaDe(chave).label} — evolução temporal` : 'Evolução temporal';
  });

  private readonly serie = computed(() => {
    const e = this.estado();
    return e.tipo === 'sucesso' ? e.visao.serie : [];
  });

  protected readonly figura = computed(() => {
    const chave = this.metricaGrafico();
    const serie = this.serie();
    return chave && temDadosMunicipio(serie, chave)
      ? montarFiguraMunicipioConectividade(serie, chave)
      : null;
  });

  protected readonly mensagemGrafico = computed(() => {
    const e = this.estado();
    if (this.catalogo() === 'erro') return 'Não foi possível carregar a lista de municípios.';
    if (e.tipo === 'erro') return e.erro.mensagem;
    if (e.tipo === 'sucesso') {
      if (e.visao.serie.every((p) => p.situacao === 'denominador_zero')) {
        return 'Nenhuma escola elegível no recorte selecionado. Denominador zero não é 0%.';
      }
      return this.figura() ? null : this.t.semDados;
    }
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

  /** Cartões do último ano do intervalo, mesmo que sem dados (como na infraestrutura). */
  protected readonly resumoItens = computed<ItemResumoComparacaoModel[]>(() => {
    const ponto = this.serie().at(-1);
    const semDado = this.textos.semDado;
    const metricas = {
      titulo: 'Métricas selecionadas',
      valor: String(this.metricasAplicadas().length),
      descricao: 'Cada uma na sua unidade',
      icone: 'pi-file',
    };
    if (!ponto) {
      return [
        { titulo: 'Escolas elegíveis', valor: semDado, icone: 'pi-building' },
        { titulo: 'Escolas com informação', valor: semDado, icone: 'pi-check-circle' },
        { titulo: 'Cobertura da informação', valor: semDado, icone: 'pi-chart-line' },
        metricas,
      ];
    }
    return [
      { titulo: 'Escolas elegíveis', valor: String(ponto.elegiveis), icone: 'pi-building' },
      {
        titulo: 'Escolas com informação',
        valor: String(ponto.comInformacao),
        descricao: `${ponto.semDados} sem dados`,
        icone: 'pi-check-circle',
      },
      {
        titulo: 'Cobertura da informação',
        valor:
          ponto.situacao === 'denominador_zero'
            ? 'Não calculada'
            : ponto.cobertura === null
              ? semDado
              : `${ponto.cobertura.toLocaleString('pt-BR')}%`,
        icone: 'pi-chart-line',
      },
      metricas,
    ];
  });
  protected readonly avisoResumo = computed(() => {
    const ponto = this.serie().at(-1);
    return ponto ? `Dados de ${ponto.ano}, último ano do intervalo selecionado.` : '';
  });

  protected readonly cartoesAno = computed(() => {
    const e = this.estado();
    if (e.tipo === 'sucesso') return e.visao.serie.map(montarCartaoAnoConectividade);
    return montarCartoesAnoVazios(
      this.intervaloAplicado(),
      e.tipo === 'inicial' ? 'Selecione um município' : null,
    );
  });
  protected readonly comoInterpretar = computed(() =>
    this.serie().some((p) => p.situacao === 'denominador_zero')
      ? 'Denominador zero não representa cobertura de 0%: não há nenhuma escola no recorte escolhido para ser avaliada.'
      : this.serie().some((p) => p.situacao === 'sem_dados')
        ? 'Sem dados não equivale a zero: as escolas do recorte não têm resposta válida nas métricas escolhidas neste ano.'
        : null,
  );

  protected readonly opcoesAnoTabela = computed<AppSelectOption<number>[]>(() =>
    this.serie().map((p) => ({ label: String(p.ano), value: p.ano })),
  );
  protected readonly tabela = computed(() => {
    const serie = this.serie();
    if (!serie.length) return null;
    const escolhido = this.anoEscolhido();
    const ponto = serie.find((p) => p.ano === escolhido) ?? serie.at(-1)!;
    return {
      ano: ponto.ano,
      titulo: this.t.tituloTabela(ponto.ano),
      linhas: montarLinhasMunicipio(ponto, this.metricasAplicadas()),
    };
  });

  private readonly consulta = computed<Consulta | null>(() => {
    if (this.catalogo() !== 'pronto') return null;
    const f = this.filtros();
    const municipio = this.municipioAplicado();
    if (!municipio || f.metricas.length === 0) return null;
    const [ano_inicio, ano_fim] = this.intervaloAplicado();
    return {
      municipio,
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
          consulta ? this.carregar(consulta) : of<EstadoVisao>({ tipo: 'inicial' }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((estado) => this.estado.set(estado));
  }

  ngOnInit(): void {
    this.carregarCatalogo();
  }

  /** Municípios e anos do `/filtros` de conectividade; sem municípios, os do catálogo de escolas. */
  protected carregarCatalogo(): void {
    this.catalogo.set('carregando');
    this.facade
      .listarFiltros()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((dados) => {
        this.anosDisponiveis.set(anosDisponiveisDoCatalogo(dados.anos, ANOS_PADRAO));
        if (dados.municipios.length) {
          this.definirMunicipios(dados.municipios);
          return;
        }
        this.facade
          .listarEscolasParaBusca()
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (escolas) =>
              this.definirMunicipios(
                escolas.flatMap((e) =>
                  e.codigoMunicipio !== null && e.municipio
                    ? [{ codigo: e.codigoMunicipio, nome: e.municipio }]
                    : [],
                ),
              ),
            error: () => this.catalogo.set('erro'),
          });
      });
  }

  private definirMunicipios(lista: readonly MunicipioOpcao[]): void {
    const unicos = new Map(lista.map((m) => [m.codigo, m]));
    this.municipios.set([...unicos.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')));
    this.catalogo.set(unicos.size ? 'pronto' : 'erro');
  }

  protected alterar(parcial: Partial<FiltrosMunicipioConectividade>): void {
    this.rascunho.update((r) => ({ ...r, ...parcial }));
  }

  protected onAnosChange(anos: AppRangeValue): void {
    const [min, max] = this.limitesAnos();
    this.alterar({ anos: anos[0] === min && anos[1] === max ? null : anos });
  }

  protected aplicar(): void {
    if (this.aplicarDesabilitado()) return;
    this.anoEscolhido.set(null);
    this.filtros.set(this.rascunho());
  }

  protected limpar(): void {
    this.rascunho.set(FILTROS_PADRAO);
    this.filtros.set(FILTROS_PADRAO);
    this.metricaEscolhida.set(null);
    this.anoEscolhido.set(null);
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

  private carregar({ municipio, recorte }: Consulta): Observable<EstadoVisao> {
    return this.facade.obterMunicipio(municipio, recorte).pipe(
      map((visao): EstadoVisao => ({ tipo: 'sucesso', visao })),
      catchError((erro: ErroComparacaoMunicipioModel) => of<EstadoVisao>({ tipo: 'erro', erro })),
      startWith<EstadoVisao>({ tipo: 'carregando' }),
    );
  }
}
