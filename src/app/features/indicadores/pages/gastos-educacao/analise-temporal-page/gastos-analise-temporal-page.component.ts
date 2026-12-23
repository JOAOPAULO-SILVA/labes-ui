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
import { AppSelectComponent } from '../../../../../shared/ui/select/app-select.component';
import { AppSelectOption } from '../../../../../shared/ui/select/app-select.types';
import { AbasAnaliseTemporalComponent } from '../../../components/abas-analise-temporal/abas-analise-temporal.component';
import { AvisoDadosFicticiosComponent } from '../../../components/aviso-dados-ficticios/aviso-dados-ficticios.component';
import { ComparacaoGraficoComponent } from '../../../components/comparacao-grafico/comparacao-grafico.component';
import { FiltrosAnaliseComponent } from '../../../components/filtros-analise/filtros-analise.component';
import { PaginaCabecalhoComponent } from '../../../components/pagina-cabecalho/pagina-cabecalho.component';
import { GastosEducacaoFacade } from '../../../facades/gastos-educacao.facade';
import {
  CLASSIFICACOES_EDUCACAO,
  ContaEducacao,
  SerieGastosEducacaoModel,
  ehContaEducacao,
} from '../../../models/gastos-educacao.models';
import { ErroComparacaoMunicipioModel } from '../../../models/infraestrutura.models';
import { injectTelaCompacta } from '../../../utils/tela-compacta';
import { ABAS_GASTOS_EDUCACAO } from '../abas-gastos-educacao';
import {
  OPCOES_CLASSIFICACAO,
  TEXTOS_ANALISE_TEMPORAL_GASTOS,
  classificarSerieGastos,
  descreverFonteSerie,
  montarAvisosCobertura,
  montarFiguraGastos,
  montarLinhasSerieGastos,
} from './analise-temporal-gastos';

interface FiltrosSerie {
  municipio: number | null;
  conta: ContaEducacao;
}

type EstadoSerie =
  | { tipo: 'inicial' }
  | { tipo: 'carregando' }
  | { tipo: 'erro'; erro: ErroComparacaoMunicipioModel }
  | { tipo: 'sucesso'; serie: SerieGastosEducacaoModel };

const FILTROS_VAZIOS: FiltrosSerie = { municipio: null, conta: '12' };

/** Erros em que tentar de novo pode resolver. */
const ERROS_RECUPERAVEIS = new Set([
  'internal_error',
  'warehouse_unavailable',
  'source_data_inconsistent',
  'network_error',
]);

/**
 * FE23 (#105) — série temporal dos gastos municipais com Educação (H2 #98, BE20 #104). Abre com
 * o município recebido da consulta anual (`?municipio=`) e permite alternar entre o total da
 * função 12 e as três subfunções. Título, gráfico, tabela e avisos saem da mesma série, então
 * trocam juntos; durante o carregamento e em erro, os valores anteriores saem da tela.
 */
@Component({
  selector: 'app-gastos-analise-temporal-page',
  standalone: true,
  imports: [
    FormsModule,
    AbasAnaliseTemporalComponent,
    AppButtonComponent,
    AppSelectComponent,
    AvisoDadosFicticiosComponent,
    ComparacaoGraficoComponent,
    FiltrosAnaliseComponent,
    PaginaCabecalhoComponent,
  ],
  templateUrl: './gastos-analise-temporal-page.component.html',
  styleUrls: [
    '../../infraestrutura/analise-temporal-page/analise-temporal-page.component.scss',
    '../../distorcao-idade-serie/visao-geral-page/distorcao-visao-geral-page.component.scss',
    '../consulta-anual-page/gastos-consulta-anual-page.component.scss',
    './gastos-analise-temporal-page.component.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GastosAnaliseTemporalPageComponent {
  private readonly facade = inject(GastosEducacaoFacade);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly textos = TEXTOS_ANALISE_TEMPORAL_GASTOS;
  protected readonly abas = ABAS_GASTOS_EDUCACAO;
  protected readonly telaCompacta = injectTelaCompacta();
  protected readonly opcoesClassificacao = OPCOES_CLASSIFICACAO;
  protected readonly avisoFicticio =
    'Os valores desta série são simulados no formato do contrato da BE20 e não são despesas oficiais da DCA/Siconfi (exceto as amostras de Mocajuba em 2023 e 2024 e de Belém em 2024). Desative `gastosSerieFicticia` no environment para consultar a API.';

  private readonly municipios = toSignal(this.facade.listarMunicipios(), { initialValue: [] });
  protected readonly opcoesMunicipio = computed<AppSelectOption<number>[]>(() =>
    this.municipios().map((m) => ({ label: m.nome, value: m.codigo })),
  );

  /** Filtros aplicados (consultados). */
  protected readonly filtros = signal<FiltrosSerie>(FILTROS_VAZIOS);
  /** Filtros em edição; viram consulta só em "Aplicar". */
  protected readonly rascunho = signal<FiltrosSerie>(FILTROS_VAZIOS);
  protected readonly estado = signal<EstadoSerie>({ tipo: 'inicial' });
  /** Incrementado por "Tentar novamente" para repetir a mesma consulta. */
  private readonly tentativa = signal(0);

  protected readonly aplicarDesabilitado = computed(() => this.rascunho().municipio === null);

  protected readonly serie = computed(() => {
    const e = this.estado();
    return e.tipo === 'sucesso' ? e.serie : null;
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
    () => this.facade.serieUsaDadosFicticios || !!this.serie()?.ficticio,
  );

  private readonly nomeMunicipio = (codigo: number | null): string | null =>
    this.municipios().find((m) => m.codigo === codigo)?.nome ?? null;

  protected readonly resumoFiltros = computed(() => {
    const f = this.filtros();
    const nome = this.nomeMunicipio(f.municipio);
    return nome ? `${nome} · ${CLASSIFICACOES_EDUCACAO[f.conta]}` : 'Nenhum município selecionado';
  });

  /**
   * Tudo o que depende da série sai daqui, de uma vez: título, figura, tabela e avisos nunca
   * misturam classificações diferentes.
   */
  protected readonly visao = computed(() => {
    const serie = this.serie();
    if (!serie) return null;
    const situacao = classificarSerieGastos(serie);
    return {
      situacao,
      titulo: this.textos.tituloGrafico(serie.classificacao),
      figura: montarFiguraGastos(serie, !this.telaCompacta()),
      linhas: situacao === 'sem_exercicios' ? [] : montarLinhasSerieGastos(serie),
      legendaTabela: this.textos.legendaTabela(serie.classificacao, serie.municipio.nome),
      avisos: montarAvisosCobertura(serie),
      fonte: descreverFonteSerie(serie),
    };
  });

  /** Antes da resposta, o título acompanha a classificação aplicada. */
  protected readonly tituloGrafico = computed(
    () =>
      this.visao()?.titulo ??
      this.textos.tituloGrafico(CLASSIFICACOES_EDUCACAO[this.filtros().conta]),
  );

  protected readonly mensagemGrafico = computed(() => {
    const e = this.estado();
    if (e.tipo === 'inicial') return this.textos.inicial;
    if (e.tipo === 'erro') return e.erro.mensagem;
    const v = this.visao();
    if (v?.situacao === 'sem_exercicios') return this.textos.semExercicios;
    if (v?.situacao === 'sem_valores') {
      return this.textos.semValores(this.serie()?.classificacao ?? '');
    }
    return null;
  });

  constructor() {
    const params = this.route.snapshot.queryParamMap;
    const municipio = Number(params.get('municipio'));
    const conta = params.get('conta');
    if (Number.isInteger(municipio) && municipio > 0) {
      const inicial: FiltrosSerie = {
        municipio,
        conta: ehContaEducacao(conta) ? conta : FILTROS_VAZIOS.conta,
      };
      this.rascunho.set(inicial);
      this.filtros.set(inicial);
    }

    const consulta = computed(() => ({ filtros: this.filtros(), tentativa: this.tentativa() }));
    toObservable(consulta)
      .pipe(
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
        switchMap(({ filtros }) =>
          filtros.municipio !== null
            ? this.carregarSerie(filtros.municipio, filtros.conta)
            : of<EstadoSerie>({ tipo: 'inicial' }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((estado) => this.estado.set(estado));
  }

  protected alterarMunicipio(municipio: number | null): void {
    this.rascunho.update((r) => ({ ...r, municipio }));
  }

  protected alterarClassificacao(conta: ContaEducacao | null): void {
    if (conta) this.rascunho.update((r) => ({ ...r, conta }));
  }

  protected aplicar(): void {
    if (this.aplicarDesabilitado()) return;
    this.filtros.set(this.rascunho());
    this.sincronizarUrl();
  }

  /** "Limpar": volta ao estado inicial, sem município, com o total da Educação. */
  protected limpar(): void {
    this.rascunho.set(FILTROS_VAZIOS);
    this.filtros.set(FILTROS_VAZIOS);
    this.sincronizarUrl();
  }

  /** Abrir a gaveta parte dos filtros aplicados; fechar sem aplicar descarta o rascunho. */
  protected reiniciarRascunho(): void {
    this.rascunho.set(this.filtros());
  }

  protected tentarNovamente(): void {
    this.tentativa.update((n) => n + 1);
  }

  /** A URL guarda município e classificação: recarregar ou voltar mantém a seleção. */
  private sincronizarUrl(): void {
    const { municipio, conta } = this.filtros();
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { municipio, conta: municipio === null ? null : conta },
      replaceUrl: true,
    });
  }

  private carregarSerie(municipio: number, conta: ContaEducacao): Observable<EstadoSerie> {
    return this.facade.obterSerie(municipio, conta).pipe(
      map((serie): EstadoSerie => ({ tipo: 'sucesso', serie })),
      catchError((erro: ErroComparacaoMunicipioModel) => of<EstadoSerie>({ tipo: 'erro', erro })),
      startWith<EstadoSerie>({ tipo: 'carregando' }),
    );
  }
}
