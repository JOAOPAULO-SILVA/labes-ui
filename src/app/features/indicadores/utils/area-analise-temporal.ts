/**
 * Áreas da análise temporal (escola × município, visão Município e comparação múltipla).
 *
 * As telas foram feitas para infraestrutura (REQ07, BE13/BE15) e servem também para
 * acessibilidade (BE23): cada rota fornece a configuração da área em `AREA_ANALISE_TEMPORAL`
 * (padrão: infraestrutura). Conectividade tem telas próprias (`pages/conectividade/`), porque a
 * BE24 agrega cada métrica pelo seu tipo e não calcula índice.
 */
import { InjectionToken } from '@angular/core';

import {
  ABAS_ANALISE_TEMPORAL_INFRAESTRUTURA,
  AbaAnaliseTemporal,
} from '../components/abas-analise-temporal/abas-analise-temporal.component';
import {
  INDICADORES_METODOLOGIA,
  LABELS_INDICADORES,
  TextosComparacaoModel,
  textosComparacaoDaArea,
} from '../mappers/comparacao-grafico.mapper';
import { TextosMunicipioModel, textosMunicipioDaArea } from '../mappers/visao-municipio.mapper';
import { MINIMO_ANOS_BE23 } from '../models/acessibilidade-temporal.contrato';

export type AreaAnaliseTemporal = 'infraestrutura' | 'acessibilidade';

/** Anos dos dados fictícios, os mesmos do período padrão da infraestrutura. */
export const ANOS_FICTICIOS = [2022, 2023, 2024, 2025] as const;

export interface TextosComparacaoMultiplaModel {
  titulo: string;
  subtitulo: string;
  tituloGrafico: string;
  semDados: string;
}

/**
 * Seletor de indicadores da Análise por Escola (FE27): o índice da escola e a média de
 * referência passam a considerar só os recursos marcados. Usa o mesmo vocabulário da aba
 * Município. Fica desligado enquanto a BE23 não aceitar `indicadores`.
 */
export interface SeletorIndicadoresEscolaModel {
  /** Título do grupo nos filtros, como na aba Município. */
  grupo: string;
  rotulo: string;
  dica: string;
  /** Mensagem com nenhum indicador marcado. */
  erro: string;
}

export interface AvisosFicticiosAreaModel {
  escola: string | null;
  municipio: string | null;
}

export interface ConfigAreaAnaliseTemporal {
  area: AreaAnaliseTemporal;
  /** Nome da área no título, ex.: "Acessibilidade". */
  nome: string;
  indicadores: readonly string[];
  labels: Readonly<Record<string, string>>;
  abas: readonly AbaAnaliseTemporal[];
  textosEscola: TextosComparacaoModel;
  textosMunicipio: TextosMunicipioModel;
  textosComparacaoMultipla: TextosComparacaoMultiplaModel;
  /**
   * `null` quando a API calcula o índice sempre com todos os indicadores (BE13 e BE23).
   */
  seletorEscola: SeletorIndicadoresEscolaModel | null;
  /**
   * A FE27 compara a escola com "as demais da mesma rede no município": escolher a escola leva a
   * rede dela para o filtro da referência (que continua editável). Na infraestrutura, a
   * referência começa com todas as redes (REQ07).
   */
  referenciaNaRedeDaEscola: boolean;
  /** Anos inclusivos mínimos na aba da escola: 2 na BE13, 3 na BE23. */
  minimoAnosEscola: number;
  /** Aviso de prévia de cada aba quando os dados são fictícios; `null` com dados da API. */
  avisoFicticio: AvisosFicticiosAreaModel;
  /** Varia os valores fictícios da comparação múltipla entre as áreas. */
  semente: number;
}

/**
 * Acessibilidade: as 15 métricas da BE23, na ordem da API. `qt_*` e `tp_aee` contam como presença
 * quando maiores que zero; `in_acessibilidade_inexistente` entra como as demais (regra da BE23,
 * ainda não homologada por Dados).
 */
export const INDICADORES_ACESSIBILIDADE = [
  'in_acessibilidade_rampas',
  'in_acessibilidade_corrimao',
  'in_acessibilidade_elevador',
  'in_acessibilidade_pisos_tateis',
  'in_acessibilidade_vao_livre',
  'qt_salas_utilizadas_acessiveis',
  'in_acessibilidade_inexistente',
  'in_acessibilidade_sinal_tatil',
  'in_acessibilidade_sinal_sonoro',
  'in_acessibilidade_sinal_visual',
  'tp_aee',
  'in_sala_atendimento_especial',
  'in_reserva_pcd',
  'qt_prof_psicologo',
  'qt_prof_assist_social',
] as const;

export const LABELS_ACESSIBILIDADE: Readonly<Record<string, string>> = {
  in_acessibilidade_rampas: 'Rampas de acesso',
  in_acessibilidade_corrimao: 'Corrimão',
  in_acessibilidade_elevador: 'Elevador',
  in_acessibilidade_pisos_tateis: 'Pisos táteis',
  in_acessibilidade_vao_livre: 'Vão livre',
  qt_salas_utilizadas_acessiveis: 'Salas acessíveis',
  in_acessibilidade_inexistente: 'Nenhum recurso de acessibilidade (declarado)',
  in_acessibilidade_sinal_tatil: 'Sinalização tátil',
  in_acessibilidade_sinal_sonoro: 'Sinalização sonora',
  in_acessibilidade_sinal_visual: 'Sinalização visual',
  tp_aee: 'Atendimento educacional especializado',
  in_sala_atendimento_especial: 'Sala de atendimento especial',
  in_reserva_pcd: 'Reserva de vagas PCD',
  qt_prof_psicologo: 'Profissionais de psicologia',
  qt_prof_assist_social: 'Profissionais de assistência social',
};

/** Abas de acessibilidade: as duas visões e o panorama do Pará. */
export function abasDaArea(area: string): AbaAnaliseTemporal[] {
  const base = `/indicadores/${area}/analise-temporal`;
  return [
    { rotulo: 'Análise por Escola', rota: base, icone: 'pi-building', exata: true },
    { rotulo: 'Análise por Município', rota: `${base}/municipio`, icone: 'pi-map-marker' },
    { rotulo: 'Panorama do Pará', rota: `${base}/panorama`, icone: 'pi-chart-line' },
  ];
}

function textosComparacaoMultipla(nome: string, termo: string): TextosComparacaoMultiplaModel {
  return {
    titulo: `${nome} • Comparação múltipla`,
    subtitulo: `Compare a evolução do índice de ${termo} de até três escolas ou municípios.`,
    tituloGrafico: `Percentual de recursos de ${termo} disponíveis — evolução temporal`,
    semDados: `Não existem dados de ${termo} suficientes para os itens selecionados no período de 2022 a 2025.`,
  };
}

const CASOS_SIMULADOS =
  'Para conferir os estados da tela, há casos simulados: falha de consulta em Breves, nenhuma escola com elevador em Cametá (zero declarado), rede Federal sem escolas de referência e anos sem informação em parte das escolas e dos municípios.';

const TEXTOS_ESCOLA_ACESSIBILIDADE = textosComparacaoDaArea('Acessibilidade', 'acessibilidade');

export const AREA_INFRAESTRUTURA: ConfigAreaAnaliseTemporal = {
  area: 'infraestrutura',
  nome: 'Infraestrutura',
  indicadores: INDICADORES_METODOLOGIA,
  labels: LABELS_INDICADORES,
  abas: ABAS_ANALISE_TEMPORAL_INFRAESTRUTURA,
  textosEscola: textosComparacaoDaArea('Infraestrutura', 'infraestrutura'),
  textosMunicipio: textosMunicipioDaArea('Infraestrutura', 'infraestrutura'),
  textosComparacaoMultipla: textosComparacaoMultipla('Infraestrutura', 'infraestrutura'),
  seletorEscola: null,
  referenciaNaRedeDaEscola: false,
  minimoAnosEscola: 2,
  avisoFicticio: { escola: null, municipio: null },
  semente: 0,
};

export const AREA_ACESSIBILIDADE: ConfigAreaAnaliseTemporal & { area: 'acessibilidade' } = {
  area: 'acessibilidade',
  nome: 'Acessibilidade',
  indicadores: INDICADORES_ACESSIBILIDADE,
  labels: LABELS_ACESSIBILIDADE,
  abas: abasDaArea('acessibilidade'),
  textosEscola: {
    ...TEXTOS_ESCOLA_ACESSIBILIDADE,
    regras: [
      ...TEXTOS_ESCOLA_ACESSIBILIDADE.regras,
      'O índice considera as 15 métricas de acessibilidade do Censo Escolar. Salas acessíveis, profissionais de psicologia e de assistência social e o atendimento educacional especializado contam como presentes quando são maiores que zero.',
      'O município de referência de cada ano é o do registro da escola no Censo daquele ano.',
    ],
  },
  textosMunicipio: textosMunicipioDaArea('Acessibilidade', 'acessibilidade'),
  textosComparacaoMultipla: textosComparacaoMultipla('Acessibilidade', 'acessibilidade'),
  // A BE23 não recebe `indicadores`: o índice usa sempre as 15 métricas. O seletor volta quando
  // a API aceitar o recorte (ver docs/contratos/acessibilidade-conectividade-be23-be24.md).
  seletorEscola: null,
  referenciaNaRedeDaEscola: true,
  minimoAnosEscola: MINIMO_ANOS_BE23,
  avisoFicticio: {
    escola: `Os valores desta análise são simulados. A consulta da BE23 (#120) já está no labes-api, mas ainda não foi conferida no ambiente publicado. A tela já segue o contrato dela: as 15 métricas de acessibilidade, a referência nas demais escolas da mesma rede no município e um intervalo de no mínimo 3 anos. ${CASOS_SIMULADOS}`,
    municipio: `Os valores desta análise são simulados: a BE23 (#120) publicou só a comparação por escola, sem a rota da visão Município. A tela usa as mesmas 15 métricas e a mesma regra de cálculo da BE23. ${CASOS_SIMULADOS}`,
  },
  semente: 1_000_003,
};

/** Área da tela; a rota de acessibilidade fornece a sua. */
export const AREA_ANALISE_TEMPORAL = new InjectionToken<ConfigAreaAnaliseTemporal>(
  'AREA_ANALISE_TEMPORAL',
  { providedIn: 'root', factory: () => AREA_INFRAESTRUTURA },
);
