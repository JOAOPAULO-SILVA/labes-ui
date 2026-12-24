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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  Observable,
  Subject,
  catchError,
  distinctUntilChanged,
  map,
  of,
  startWith,
  switchMap,
} from 'rxjs';

import { AppButtonComponent } from '../../../../../shared/ui/button/app-button.component';
import { AppSelectComponent } from '../../../../../shared/ui/select/app-select.component';
import { AppSelectOption } from '../../../../../shared/ui/select/app-select.types';
import { AbasAnaliseTemporalComponent } from '../../../components/abas-analise-temporal/abas-analise-temporal.component';
import { AvisoDadosFicticiosComponent } from '../../../components/aviso-dados-ficticios/aviso-dados-ficticios.component';
import { ComparacaoResumoComponent } from '../../../components/comparacao-resumo/comparacao-resumo.component';
import { FiltrosAnaliseComponent } from '../../../components/filtros-analise/filtros-analise.component';
import { PaginaCabecalhoComponent } from '../../../components/pagina-cabecalho/pagina-cabecalho.component';
import { GastosEducacaoFacade } from '../../../facades/gastos-educacao.facade';
import { ConsultaAnualGastosModel } from '../../../models/gastos-educacao.models';
import { ErroComparacaoMunicipioModel } from '../../../models/infraestrutura.models';
import { injectTelaCompacta } from '../../../utils/tela-compacta';
import { ABAS_GASTOS_EDUCACAO } from '../abas-gastos-educacao';
import {
  TEXTOS_CONSULTA_ANUAL_GASTOS,
  descreverFonteGastos,
  montarCartoesGastos,
  montarCartoesGastosVazios,
  montarLinhasGastos,
  semDados,
} from './consulta-anual-gastos';

interface FiltrosGastos {
  municipio: number | null;
  ano: number | null;
}

type EstadoExercicios =
  | { tipo: 'inicial' }
  | { tipo: 'carregando' }
  | { tipo: 'erro' }
  | { tipo: 'pronto'; anos: number[]; ficticio: boolean };

type EstadoConsulta =
  | { tipo: 'inicial' }
  | { tipo: 'carregando' }
  | { tipo: 'erro'; erro: ErroComparacaoMunicipioModel }
  | { tipo: 'sucesso'; consulta: ConsultaAnualGastosModel };

const FILTROS_VAZIOS: FiltrosGastos = { municipio: null, ano: null };

/** Erros em que tentar de novo pode resolver. */
const ERROS_RECUPERAVEIS = new Set([
  'internal_error',
  'warehouse_unavailable',
  'source_data_inconsistent',
  'network_error',
]);

/**
 * FE22 (#100) — consulta anual dos gastos municipais com Educação (H1 #97, BE19 #99): total
 * oficial da função 12 e as três subfunções, com valor e participação. Os filtros só valem
 * depois de "Aplicar"; ao trocar a consulta, os valores anteriores saem da tela.
 */
@Component({
  selector: 'app-gastos-consulta-anual-page',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    AbasAnaliseTemporalComponent,
    AppButtonComponent,
    AppSelectComponent,
    AvisoDadosFicticiosComponent,
    ComparacaoResumoComponent,
    FiltrosAnaliseComponent,
    PaginaCabecalhoComponent,
  ],
  templateUrl: './gastos-consulta-anual-page.component.html',
  styleUrls: [
    '../../infraestrutura/analise-temporal-page/analise-temporal-page.component.scss',
    '../../distorcao-idade-serie/visao-geral-page/distorcao-visao-geral-page.component.scss',
    './gastos-consulta-anual-page.component.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GastosConsultaAnualPageComponent {
  private readonly facade = inject(GastosEducacaoFacade);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly abas = ABAS_GASTOS_EDUCACAO;
  /** Município vindo da série temporal (FE23): aplica sozinho quando os exercícios chegam. */
  private aplicarAoCarregarExercicios = false;

  protected readonly textos = TEXTOS_CONSULTA_ANUAL_GASTOS;
  protected readonly telaCompacta = injectTelaCompacta();
  protected readonly avisoFicticio =
    'Os valores desta tela são simulados no formato do contrato da BE19 e não são despesas oficiais da DCA/Siconfi (exceto as amostras de 2024 de Mocajuba e Belém). Desative `gastosFicticio` no environment para consultar a API.';

  private readonly municipios = toSignal(this.facade.listarMunicipios(), { initialValue: [] });
  protected readonly opcoesMunicipio = computed<AppSelectOption<number>[]>(() =>
    this.municipios().map((m) => ({ label: m.nome, value: m.codigo })),
  );

  /** Filtros aplicados (consultados). */
  protected readonly filtros = signal<FiltrosGastos>(FILTROS_VAZIOS);
  /** Filtros em edição; viram consulta só em "Aplicar". */
  protected readonly rascunho = signal<FiltrosGastos>(FILTROS_VAZIOS);
  /** Exercícios do município em edição. */
  protected readonly exercicios = signal<EstadoExercicios>({ tipo: 'inicial' });
  protected readonly estado = signal<EstadoConsulta>({ tipo: 'inicial' });
  /** Incrementado por "Tentar novamente" para repetir a mesma consulta. */
  private readonly tentativa = signal(0);
  private readonly municipioRascunho$ = new Subject<number | null>();

  protected readonly opcoesExercicio = computed<AppSelectOption<number>[]>(() => {
    const e = this.exercicios();
    return e.tipo === 'pronto'
      ? [...e.anos].reverse().map((a) => ({ label: String(a), value: a }))
      : [];
  });
  protected readonly dicaExercicio = computed(() => {
    const e = this.exercicios();
    if (e.tipo === 'pronto' && e.anos.length === 0) return this.textos.filtros.semExercicios;
    return '';
  });
  protected readonly placeholderExercicio = computed(() =>
    this.rascunho().municipio !== null && this.exercicios().tipo === 'pronto'
      ? this.textos.filtros.exercicioVazio
      : this.textos.filtros.exercicioPlaceholder,
  );
  protected readonly erroExercicio = computed(() =>
    this.exercicios().tipo === 'erro' ? this.textos.filtros.erroExercicios : '',
  );

  protected readonly aplicarDesabilitado = computed(() => {
    const r = this.rascunho();
    return r.municipio === null || r.ano === null || this.exercicios().tipo !== 'pronto';
  });

  protected readonly consulta = computed(() => {
    const e = this.estado();
    return e.tipo === 'sucesso' ? e.consulta : null;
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
    () => this.facade.usaDadosFicticios || !!this.consulta()?.ficticio,
  );

  protected readonly vazio = computed(() => {
    const c = this.consulta();
    return !!c && semDados(c);
  });

  private readonly nomeMunicipio = (codigo: number | null): string | null =>
    this.municipios().find((m) => m.codigo === codigo)?.nome ?? null;

  protected readonly resumoFiltros = computed(() => {
    const f = this.filtros();
    const nome = this.nomeMunicipio(f.municipio);
    if (!nome || f.ano === null) return 'Nenhum município selecionado';
    return `${nome} · Exercício ${f.ano}`;
  });

  protected readonly cartoes = computed(() => {
    const c = this.consulta();
    if (c) return montarCartoesGastos(c);
    const descricao =
      this.estado().tipo === 'inicial' ? 'Selecione município e exercício' : undefined;
    return montarCartoesGastosVazios(this.filtros().ano, descricao);
  });

  protected readonly tabela = computed(() => {
    const c = this.consulta();
    if (!c || semDados(c)) return null;
    return {
      legenda: `${c.municipio.nome} · Exercício ${c.ano} · Participação no total da função Educação (12)`,
      linhas: montarLinhasGastos(c),
    };
  });

  protected readonly descricaoFonte = computed(() => {
    const c = this.consulta();
    return c ? descreverFonteGastos(c) : null;
  });

  constructor() {
    this.municipioRascunho$
      .pipe(
        switchMap((codigo) => (codigo === null ? of(null) : this.carregarExercicios(codigo))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((estado) => {
        this.exercicios.set(estado ?? { tipo: 'inicial' });
        if (estado?.tipo !== 'pronto') return;
        // Mantém o exercício escolhido se o município novo o tiver; senão, o mais recente.
        this.rascunho.update((r) => ({
          ...r,
          ano: r.ano !== null && estado.anos.includes(r.ano) ? r.ano : (estado.anos.at(-1) ?? null),
        }));
        if (this.aplicarAoCarregarExercicios) {
          this.aplicarAoCarregarExercicios = false;
          this.aplicar();
        }
      });

    const consulta = computed(() => ({ filtros: this.filtros(), tentativa: this.tentativa() }));
    toObservable(consulta)
      .pipe(
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
        switchMap(({ filtros }) =>
          filtros.municipio !== null && filtros.ano !== null
            ? this.carregarConsulta(filtros.municipio, filtros.ano)
            : of<EstadoConsulta>({ tipo: 'inicial' }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((estado) => this.estado.set(estado));

    const municipio = Number(this.route.snapshot.queryParamMap.get('municipio'));
    if (Number.isInteger(municipio) && municipio > 0) {
      this.aplicarAoCarregarExercicios = true;
      this.alterarMunicipio(municipio);
    }
  }

  protected alterarMunicipio(municipio: number | null): void {
    if (municipio === this.rascunho().municipio) return;
    this.rascunho.update((r) => ({ ...r, municipio }));
    this.municipioRascunho$.next(municipio);
  }

  protected alterarAno(ano: number | null): void {
    this.rascunho.update((r) => ({ ...r, ano }));
  }

  protected aplicar(): void {
    if (this.aplicarDesabilitado()) return;
    this.filtros.set(this.rascunho());
    this.sincronizarUrl();
  }

  /** "Limpar": volta ao estado inicial, sem município. */
  protected limpar(): void {
    this.rascunho.set(FILTROS_VAZIOS);
    this.filtros.set(FILTROS_VAZIOS);
    this.municipioRascunho$.next(null);
    this.sincronizarUrl();
  }

  /** A URL guarda o município: recarregar ou trocar de aba mantém a seleção. */
  private sincronizarUrl(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { municipio: this.filtros().municipio },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** Abrir a gaveta parte dos filtros aplicados; fechar sem aplicar descarta o rascunho. */
  protected reiniciarRascunho(): void {
    const aplicados = this.filtros();
    const municipioMudou = aplicados.municipio !== this.rascunho().municipio;
    this.rascunho.set(aplicados);
    if (municipioMudou) this.municipioRascunho$.next(aplicados.municipio);
  }

  protected tentarNovamente(): void {
    this.tentativa.update((n) => n + 1);
  }

  private carregarExercicios(codigo: number): Observable<EstadoExercicios> {
    return this.facade.listarExercicios(codigo).pipe(
      map((e): EstadoExercicios => ({ tipo: 'pronto', anos: e.anos, ficticio: e.ficticio })),
      catchError(() => of<EstadoExercicios>({ tipo: 'erro' })),
      startWith<EstadoExercicios>({ tipo: 'carregando' }),
    );
  }

  private carregarConsulta(municipio: number, ano: number): Observable<EstadoConsulta> {
    return this.facade.obterConsultaAnual(municipio, ano).pipe(
      map((consulta): EstadoConsulta => ({ tipo: 'sucesso', consulta })),
      catchError((erro: ErroComparacaoMunicipioModel) =>
        of<EstadoConsulta>({ tipo: 'erro', erro }),
      ),
      startWith<EstadoConsulta>({ tipo: 'carregando' }),
    );
  }
}
