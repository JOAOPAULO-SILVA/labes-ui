import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, catchError, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';

import { AppButtonComponent } from '../../../../../shared/ui/button/app-button.component';
import { AppInputComponent } from '../../../../../shared/ui/input/app-input.component';
import { AppSelectComponent } from '../../../../../shared/ui/select/app-select.component';
import { AppSelectOption } from '../../../../../shared/ui/select/app-select.types';
import { AbasAnaliseTemporalComponent } from '../../../components/abas-analise-temporal/abas-analise-temporal.component';
import { AvisoDadosFicticiosComponent } from '../../../components/aviso-dados-ficticios/aviso-dados-ficticios.component';
import { ComparacaoGraficoComponent } from '../../../components/comparacao-grafico/comparacao-grafico.component';
import { FiltrosAnaliseComponent } from '../../../components/filtros-analise/filtros-analise.component';
import { PaginaCabecalhoComponent } from '../../../components/pagina-cabecalho/pagina-cabecalho.component';
import { GastosExploradorFacade } from '../../../facades/gastos-explorador.facade';
import { ehContaEducacao } from '../../../models/gastos-educacao.models';
import {
  ANO_FIM_EXPLORADOR,
  ANO_INICIO_EXPLORADOR,
  ConsultaSerieExploradorModel,
  ExploradorGastosModel,
  MEDIDAS_EXPLORADOR,
  MedidaExplorador,
  REFERENCIAS_EXPLORADOR,
  ReferenciaExplorador,
  SerieExploradorModel,
  ehMedidaExplorador,
  ehReferenciaExplorador,
} from '../../../models/gastos-explorador.models';
import { ErroComparacaoMunicipioModel } from '../../../models/infraestrutura.models';
import { injectTelaCompacta } from '../../../utils/tela-compacta';
import { ABAS_GASTOS_EDUCACAO } from '../abas-gastos-educacao';
import {
  TEXTOS_EVOLUCAO_EXPLORADOR,
  evolucaoNaoSeAplica,
  montarAvisosEvolucaoExplorador,
  montarFiguraEvolucaoExplorador,
  montarLinhasEvolucaoExplorador,
  nomeReferencia,
} from './evolucao-explorador';
import {
  OPCOES_ANO_EXPLORADOR,
  OPCOES_MEDIDA_EXPLORADOR,
  OPCOES_REFERENCIA_EXPLORADOR,
  TEXTOS_EXPLORADOR_GASTOS,
  descreverFonteExplorador,
  descreverGruposReferencia,
  idLinhaExplorador,
  legendaTabelaExplorador,
  montarAvisosExplorador,
  montarLinhasExplorador,
} from './explorador-gastos';

interface FiltrosExplorador {
  principal: number | null;
  comparado: number | null;
  ano: number;
  medida: MedidaExplorador;
  referencia: ReferenciaExplorador;
}

type EstadoExplorador =
  | { tipo: 'inicial' }
  | { tipo: 'carregando' }
  | { tipo: 'erro'; erro: ErroComparacaoMunicipioModel }
  | { tipo: 'sucesso'; explorador: ExploradorGastosModel };

type EstadoSerie =
  | { tipo: 'inicial' }
  | { tipo: 'carregando' }
  | { tipo: 'erro'; erro: ErroComparacaoMunicipioModel }
  | { tipo: 'sucesso'; serie: SerieExploradorModel };

/** 2024 é o exercício mais recente com os 22 municípios na DCA (Acará e Mocajuba não têm 2025). */
const FILTROS_PADRAO: FiltrosExplorador = {
  principal: null,
  comparado: null,
  ano: 2024,
  medida: 'valor',
  referencia: 'regional',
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
 * FE25 (#118) — Explorador de despesas por função e subfunção (H4 #110, BE22 #117). Compara dois
 * municípios e as médias regional e do SIE num exercício e numa medida. A tabela expande e
 * recolhe a função 12, filtra as contas por nome ou código e, em telas estreitas, vira cartões.
 * Durante o carregamento e em erro, os valores anteriores saem da tela.
 *
 * FE26 (#119) — Selecionar uma linha (clique, Enter ou Espaço) abre a evolução de 2022 a 2025
 * da conta, com os mesmos municípios, medida e referência, no gráfico da FE23 (#105).
 */
@Component({
  selector: 'app-gastos-explorador-page',
  standalone: true,
  imports: [
    FormsModule,
    AbasAnaliseTemporalComponent,
    AppButtonComponent,
    AppInputComponent,
    AppSelectComponent,
    AvisoDadosFicticiosComponent,
    ComparacaoGraficoComponent,
    FiltrosAnaliseComponent,
    PaginaCabecalhoComponent,
  ],
  templateUrl: './gastos-explorador-page.component.html',
  styleUrls: [
    '../../infraestrutura/analise-temporal-page/analise-temporal-page.component.scss',
    '../../distorcao-idade-serie/visao-geral-page/distorcao-visao-geral-page.component.scss',
    '../consulta-anual-page/gastos-consulta-anual-page.component.scss',
    '../analise-temporal-page/gastos-analise-temporal-page.component.scss',
    './gastos-explorador-page.component.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GastosExploradorPageComponent {
  private readonly facade = inject(GastosExploradorFacade);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly textos = TEXTOS_EXPLORADOR_GASTOS;
  protected readonly textosEvolucao = TEXTOS_EVOLUCAO_EXPLORADOR;
  protected readonly abas = ABAS_GASTOS_EDUCACAO;
  protected readonly telaCompacta = injectTelaCompacta();
  protected readonly opcoesAno = OPCOES_ANO_EXPLORADOR;
  protected readonly opcoesMedida = OPCOES_MEDIDA_EXPLORADOR;
  protected readonly opcoesReferencia = OPCOES_REFERENCIA_EXPLORADOR;
  protected readonly idLinha = idLinhaExplorador;

  private readonly municipios = toSignal(this.facade.listarMunicipios(), { initialValue: [] });
  protected readonly opcoesPrincipal = computed<AppSelectOption<number>[]>(() =>
    this.municipios().map((m) => ({ label: m.nome, value: m.codigo })),
  );

  /** Filtros aplicados (consultados). */
  protected readonly filtros = signal<FiltrosExplorador>(FILTROS_PADRAO);
  /** Filtros em edição; viram consulta só em "Aplicar". */
  protected readonly rascunho = signal<FiltrosExplorador>(FILTROS_PADRAO);
  protected readonly estado = signal<EstadoExplorador>({ tipo: 'inicial' });
  private readonly tentativa = signal(0);

  /** Busca por nome ou código e agregadoras recolhidas: só mudam a exibição, não consultam. */
  protected readonly busca = signal('');
  private readonly recolhidas = signal<ReadonlySet<string>>(new Set());

  /** FE26: a linha da tabela cuja evolução aparece no gráfico. */
  private readonly contaSelecionada = signal('12');
  protected readonly estadoSerie = signal<EstadoSerie>({ tipo: 'inicial' });
  private readonly tentativaSerie = signal(0);
  private readonly secaoEvolucao = viewChild<ElementRef<HTMLElement>>('secaoEvolucao');

  /** O segundo município não pode repetir o principal. */
  protected readonly opcoesComparado = computed<AppSelectOption<number>[]>(() => {
    const principal = this.rascunho().principal;
    return this.municipios()
      .filter((m) => m.codigo !== principal)
      .map((m) => ({ label: m.nome, value: m.codigo }));
  });

  protected readonly aplicarDesabilitado = computed(() => {
    const r = this.rascunho();
    return r.principal === null || r.comparado === null || r.principal === r.comparado;
  });

  protected readonly explorador = computed(() => {
    const e = this.estado();
    return e.tipo === 'sucesso' ? e.explorador : null;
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
    () => this.facade.usaDadosFicticios || !!this.explorador()?.ficticio,
  );

  private nomeMunicipio(codigo: number | null): string | null {
    return this.municipios().find((m) => m.codigo === codigo)?.nome ?? null;
  }

  protected readonly resumoFiltros = computed(() => {
    const f = this.filtros();
    const principal = this.nomeMunicipio(f.principal);
    const comparado = this.nomeMunicipio(f.comparado);
    if (!principal || !comparado) return 'Nenhum município selecionado';
    return [
      `${principal} × ${comparado}`,
      String(f.ano),
      MEDIDAS_EXPLORADOR[f.medida],
      REFERENCIAS_EXPLORADOR[f.referencia],
    ].join(' · ');
  });

  /** Posição da coluna da referência escolhida entre as células (principal, comparado, regional, SIE). */
  protected readonly indiceReferencia = computed(() =>
    this.filtros().referencia === 'regional' ? 2 : 3,
  );

  /** Tudo o que depende da resposta sai daqui: tabela, avisos, fonte e grupos de referência. */
  protected readonly visao = computed(() => {
    const e = this.explorador();
    if (!e) return null;
    return {
      linhas: montarLinhasExplorador(e, { busca: this.busca(), recolhidas: this.recolhidas() }),
      legenda: legendaTabelaExplorador(e),
      principal: e.principal.nome,
      comparado: e.comparado.nome,
      avisos: montarAvisosExplorador(e),
      grupos: descreverGruposReferencia(e),
      fonte: descreverFonteExplorador(e),
    };
  });

  /** A linha escolhida precisa existir na tabela; senão, vale a primeira (a função 12). */
  protected readonly contaEvolucao = computed(() => {
    const conta = this.contaSelecionada();
    const linhas = this.explorador()?.linhas;
    if (!linhas?.length || linhas.some((l) => l.conta === conta)) return conta;
    return linhas[0].conta;
  });

  protected readonly serie = computed(() => {
    const e = this.estadoSerie();
    return e.tipo === 'sucesso' ? e.serie : null;
  });
  protected readonly carregandoSerie = computed(() => this.estadoSerie().tipo === 'carregando');
  protected readonly erroSerie = computed(() => {
    const e = this.estadoSerie();
    return e.tipo === 'erro' ? e.erro : null;
  });
  protected readonly podeTentarSerie = computed(() => {
    const erro = this.erroSerie();
    return !!erro && ERROS_RECUPERAVEIS.has(erro.codigo);
  });

  /** Gráfico, tabela por exercício e avisos da evolução saem juntos da mesma série. */
  protected readonly evolucao = computed(() => {
    const s = this.serie();
    if (!s) return null;
    const referencia = this.filtros().referencia;
    const anoTabela = this.explorador()?.ano ?? null;
    return {
      figura: montarFiguraEvolucaoExplorador(s, referencia, anoTabela),
      linhas: montarLinhasEvolucaoExplorador(s, referencia, anoTabela),
      colunas: [s.principal.nome, s.comparado.nome, nomeReferencia(s, referencia)],
      avisos: montarAvisosEvolucaoExplorador(s, referencia),
    };
  });

  /** Antes da resposta, o título acompanha a linha escolhida e a medida aplicada. */
  protected readonly tituloEvolucao = computed(() => {
    const s = this.serie();
    if (s) return this.textosEvolucao.titulo(s.classificacao, s.conta, s.medida);
    const conta = this.contaEvolucao();
    const nome = this.explorador()?.linhas.find((l) => l.conta === conta)?.nome ?? conta;
    return this.textosEvolucao.titulo(nome, conta, this.filtros().medida);
  });

  /** Mensagem no lugar do gráfico: erro, ou uma série sem nenhum valor a desenhar. */
  protected readonly mensagemEvolucao = computed(() => {
    const t = this.textosEvolucao;
    const e = this.estadoSerie();
    if (e.tipo === 'erro') return e.erro.mensagem;
    if (e.tipo === 'sucesso' && !this.evolucao()?.figura) {
      return evolucaoNaoSeAplica(e.serie) ? t.naoSeAplica : t.semValores(e.serie.classificacao);
    }
    return null;
  });

  /**
   * A seção da evolução fica fora da região viva da página (senão cada troca de linha leria o
   * gráfico e a tabela inteiros). Este aviso curto diz o que mudou; o erro tem o próprio alerta.
   */
  protected readonly anuncioEvolucao = computed(() => {
    const e = this.estadoSerie();
    if (e.tipo === 'carregando') return this.textosEvolucao.carregando;
    if (e.tipo !== 'sucesso') return '';
    return this.mensagemEvolucao() ?? this.textosEvolucao.atualizada(this.tituloEvolucao());
  });

  constructor() {
    this.lerUrl();

    // A referência só muda o destaque: a consulta depende dos municípios, do ano e da medida.
    const consulta = computed(() => {
      const { principal, comparado, ano, medida } = this.filtros();
      return { principal, comparado, ano, medida, tentativa: this.tentativa() };
    });
    toObservable(consulta)
      .pipe(
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
        switchMap((c) =>
          c.principal !== null && c.comparado !== null && c.principal !== c.comparado
            ? this.carregar({
                principal: c.principal,
                comparado: c.comparado,
                ano: c.ano,
                medida: c.medida,
              })
            : of<EstadoExplorador>({ tipo: 'inicial' }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((estado) => this.estado.set(estado));

    // FE26: a série não depende do exercício nem da referência (traz 2022–2025 e as duas médias),
    // então só muda com os municípios, a medida e a linha escolhida.
    const consultaSerie = computed(
      (): (ConsultaSerieExploradorModel & { tentativa: number }) | null => {
        const { principal, comparado, medida } = this.filtros();
        if (principal === null || comparado === null || principal === comparado) return null;
        return {
          principal,
          comparado,
          medida,
          conta: this.contaEvolucao(),
          tentativa: this.tentativaSerie(),
        };
      },
    );
    toObservable(consultaSerie)
      .pipe(
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
        switchMap((c) => (c ? this.carregarSerie(c) : of<EstadoSerie>({ tipo: 'inicial' }))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((estado) => this.estadoSerie.set(estado));
  }

  protected alterarPrincipal(principal: number | null): void {
    // O principal não pode ser também o comparado.
    this.rascunho.update((r) => ({
      ...r,
      principal,
      comparado: r.comparado === principal ? null : r.comparado,
    }));
  }

  protected alterarComparado(comparado: number | null): void {
    this.rascunho.update((r) => ({ ...r, comparado }));
  }

  protected alterarAno(ano: number | null): void {
    if (ano !== null) this.rascunho.update((r) => ({ ...r, ano }));
  }

  protected alterarMedida(medida: MedidaExplorador | null): void {
    if (medida) this.rascunho.update((r) => ({ ...r, medida }));
  }

  protected alterarReferencia(referencia: ReferenciaExplorador | null): void {
    if (referencia) this.rascunho.update((r) => ({ ...r, referencia }));
  }

  protected aplicar(): void {
    if (this.aplicarDesabilitado()) return;
    this.filtros.set(this.rascunho());
    this.sincronizarUrl();
  }

  /** "Limpar": volta ao padrão, sem municípios. */
  protected limpar(): void {
    this.rascunho.set(FILTROS_PADRAO);
    this.filtros.set(FILTROS_PADRAO);
    this.busca.set('');
    this.contaSelecionada.set('12');
    this.sincronizarUrl();
  }

  /** Abrir a gaveta parte dos filtros aplicados; fechar sem aplicar descarta o rascunho. */
  protected reiniciarRascunho(): void {
    this.rascunho.set(this.filtros());
  }

  protected tentarNovamente(): void {
    this.tentativa.update((n) => n + 1);
  }

  protected alterarBusca(texto: string | null): void {
    this.busca.set(texto ?? '');
  }

  protected tentarSerieNovamente(): void {
    this.tentativaSerie.update((n) => n + 1);
  }

  /**
   * FE26: a linha escolhida passa a ser a do gráfico. O foco continua no botão da linha, para
   * seguir comparando as contas pelo teclado.
   */
  protected selecionarConta(conta: string): void {
    this.contaSelecionada.set(conta);
    this.sincronizarUrl();
    this.mostrarEvolucao();
  }

  /**
   * Se o título da evolução estiver fora da tela (no celular, abaixo dos cartões), a página rola
   * até ele. Quando já dá para ver o gráfico, nada se mexe. Respeita a preferência por menos
   * movimento.
   */
  private mostrarEvolucao(): void {
    const secao = this.secaoEvolucao()?.nativeElement;
    const janela = secao?.ownerDocument.defaultView;
    if (!secao || !janela || typeof secao.scrollIntoView !== 'function') return;
    const folga = 160; // título da seção e o começo do gráfico
    if (secao.getBoundingClientRect().top + folga <= janela.innerHeight) return;
    const menosMovimento = janela.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    secao.scrollIntoView({ block: 'start', behavior: menosMovimento ? 'auto' : 'smooth' });
  }

  /** Expande ou recolhe as subfunções de uma agregadora. */
  protected alternar(conta: string): void {
    this.recolhidas.update((atual) => {
      const proximo = new Set(atual);
      if (!proximo.delete(conta)) proximo.add(conta);
      return proximo;
    });
  }

  /** Abre já consultando quando a URL traz os dois municípios (ex.: recarregar a página). */
  private lerUrl(): void {
    const q = this.route.snapshot.queryParamMap;
    const ano = inteiro(q.get('ano'));
    const medida = q.get('medida');
    const referencia = q.get('referencia');
    const principal = inteiro(q.get('municipio'));
    const comparado = inteiro(q.get('comparado'));
    const lidos: FiltrosExplorador = {
      principal,
      comparado: comparado !== principal ? comparado : null,
      ano:
        ano !== null && ano >= ANO_INICIO_EXPLORADOR && ano <= ANO_FIM_EXPLORADOR
          ? ano
          : FILTROS_PADRAO.ano,
      medida: ehMedidaExplorador(medida) ? medida : FILTROS_PADRAO.medida,
      referencia: ehReferenciaExplorador(referencia) ? referencia : FILTROS_PADRAO.referencia,
    };
    this.rascunho.set(lidos);
    if (lidos.principal !== null && lidos.comparado !== null) this.filtros.set(lidos);
    const conta = q.get('conta');
    if (ehContaEducacao(conta)) this.contaSelecionada.set(conta);
  }

  /**
   * A URL guarda a consulta: recarregar, voltar ou trocar de aba mantém a seleção. O principal
   * usa `municipio`, o mesmo parâmetro das outras visões de gastos.
   */
  private sincronizarUrl(): void {
    const f = this.filtros();
    const vazio = f.principal === null || f.comparado === null;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        municipio: f.principal,
        comparado: f.comparado,
        ano: vazio ? null : f.ano,
        medida: vazio ? null : f.medida,
        referencia: vazio ? null : f.referencia,
        conta: vazio ? null : this.contaSelecionada(),
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private carregarSerie(consulta: ConsultaSerieExploradorModel): Observable<EstadoSerie> {
    const { principal, comparado, conta, medida } = consulta;
    return this.facade.obterSerie({ principal, comparado, conta, medida }).pipe(
      map((serie): EstadoSerie => ({ tipo: 'sucesso', serie })),
      catchError((erro: ErroComparacaoMunicipioModel) => of<EstadoSerie>({ tipo: 'erro', erro })),
      startWith<EstadoSerie>({ tipo: 'carregando' }),
    );
  }

  private carregar(consulta: {
    principal: number;
    comparado: number;
    ano: number;
    medida: MedidaExplorador;
  }): Observable<EstadoExplorador> {
    return this.facade.obterExplorador(consulta).pipe(
      map((explorador): EstadoExplorador => ({ tipo: 'sucesso', explorador })),
      catchError((erro: ErroComparacaoMunicipioModel) =>
        of<EstadoExplorador>({ tipo: 'erro', erro }),
      ),
      startWith<EstadoExplorador>({ tipo: 'carregando' }),
    );
  }
}
