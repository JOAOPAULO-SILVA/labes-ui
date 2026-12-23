/**
 * Áreas da análise temporal (escola × município, visão Município e comparação múltipla).
 *
 * As telas foram feitas para infraestrutura (REQ07, BE13/BE15) e servem também para
 * acessibilidade e conectividade: cada rota fornece a configuração da área em
 * `AREA_ANALISE_TEMPORAL` (padrão: infraestrutura). O índice de cada área segue a mesma regra
 * da infraestrutura (indicadores sim/não, mesmo peso); para acessibilidade e conectividade a
 * lista de indicadores é provisória até a squad de dados e os requisitos a validarem.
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

export type AreaAnaliseTemporal = 'infraestrutura' | 'acessibilidade' | 'conectividade';

/** Anos dos dados fictícios, os mesmos do período padrão da infraestrutura. */
export const ANOS_FICTICIOS = [2022, 2023, 2024, 2025] as const;

export interface TextosComparacaoMultiplaModel {
  titulo: string;
  subtitulo: string;
  tituloGrafico: string;
  semDados: string;
}

/**
 * Seletor de indicadores da Análise por Escola (FE27, FE29): o índice da escola e a média de
 * referência passam a considerar só os recursos de acessibilidade ou as métricas de
 * conectividade marcados. Usa o mesmo vocabulário da aba Município.
 */
export interface SeletorIndicadoresEscolaModel {
  /** Título do grupo nos filtros, como na aba Município. */
  grupo: string;
  rotulo: string;
  dica: string;
  /** Mensagem com nenhum indicador marcado. */
  erro: string;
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
   * `null` na infraestrutura: a BE13 calcula o índice sempre com todos os indicadores. As
   * propostas da BE23 e da BE24 recebem `indicadores` também na comparação da escola.
   */
  seletorEscola: SeletorIndicadoresEscolaModel | null;
  /**
   * FE27 e FE29 comparam a escola com "as demais da mesma rede no município": escolher a escola
   * leva a rede dela para o filtro da referência (que continua editável). Na infraestrutura, a
   * referência começa com todas as redes (REQ07).
   */
  referenciaNaRedeDaEscola: boolean;
  /** Aviso de prévia quando os dados são fictícios; `null` com dados da API. */
  avisoFicticio: string | null;
  /** Varia os valores fictícios da comparação múltipla entre as áreas. */
  semente: number;
}

/** Acessibilidade: os 10 indicadores sim/não (sem `inexistente`, `tp_aee` e quantidades). */
export const INDICADORES_ACESSIBILIDADE = [
  'in_acessibilidade_rampas',
  'in_acessibilidade_corrimao',
  'in_acessibilidade_elevador',
  'in_acessibilidade_pisos_tateis',
  'in_acessibilidade_vao_livre',
  'in_acessibilidade_sinal_tatil',
  'in_acessibilidade_sinal_sonoro',
  'in_acessibilidade_sinal_visual',
  'in_sala_atendimento_especial',
  'in_reserva_pcd',
] as const;

/** Mesmos rótulos do detalhe da escola de acessibilidade. */
export const LABELS_ACESSIBILIDADE: Readonly<Record<string, string>> = {
  in_acessibilidade_rampas: 'Rampas de acesso',
  in_acessibilidade_corrimao: 'Corrimão',
  in_acessibilidade_elevador: 'Elevador',
  in_acessibilidade_pisos_tateis: 'Pisos táteis',
  in_acessibilidade_vao_livre: 'Vão livre',
  in_acessibilidade_sinal_tatil: 'Sinalização tátil',
  in_acessibilidade_sinal_sonoro: 'Sinalização sonora',
  in_acessibilidade_sinal_visual: 'Sinalização visual',
  in_sala_atendimento_especial: 'Sala de atendimento especial',
  in_reserva_pcd: 'Reserva de vagas PCD',
};

/** Conectividade: os 13 indicadores sim/não (sem `tp_rede_local` e quantidades). */
export const INDICADORES_CONECTIVIDADE = [
  'in_internet',
  'in_internet_alunos',
  'in_internet_administrativo',
  'in_internet_aprendizagem',
  'in_internet_comunidade',
  'in_banda_larga',
  'in_acesso_internet_computador',
  'in_aces_internet_disp_pessoais',
  'in_computador',
  'in_desktop_aluno',
  'in_comp_portatil_aluno',
  'in_tablet_aluno',
  'in_redes_sociais',
] as const;

/** Mesmos rótulos do detalhe da escola de conectividade. */
export const LABELS_CONECTIVIDADE: Readonly<Record<string, string>> = {
  in_internet: 'Internet',
  in_internet_alunos: 'Internet para alunos',
  in_internet_administrativo: 'Internet administrativo',
  in_internet_aprendizagem: 'Internet para aprendizagem',
  in_internet_comunidade: 'Internet para a comunidade',
  in_banda_larga: 'Banda larga',
  in_acesso_internet_computador: 'Acesso à internet via computador',
  in_aces_internet_disp_pessoais: 'Acesso à internet via dispositivos pessoais',
  in_computador: 'Computador',
  in_desktop_aluno: 'Desktop para alunos',
  in_comp_portatil_aluno: 'Computador portátil para alunos',
  in_tablet_aluno: 'Tablet para alunos',
  in_redes_sociais: 'Redes sociais',
};

/** Abas de acessibilidade e conectividade: as duas visões e o panorama do Pará. */
function abasDaArea(area: AreaAnaliseTemporal): AbaAnaliseTemporal[] {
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

const avisoFicticio = (termo: string, api: string, zero: string): string =>
  `Os valores desta análise são simulados: a API de ${termo} (${api}) ainda não tem as rotas de comparação escola × município e de visão Município. Os indicadores do índice são provisórios (só os indicadores sim/não, com o mesmo peso, como na infraestrutura). Para conferir os estados da tela, há casos simulados: falha de consulta em Breves, nenhuma escola com ${zero} em Cametá (zero declarado), rede Federal sem escolas de referência e anos sem informação em parte das escolas e dos municípios. Os valores serão trocados pelos dados reais quando a API estiver disponível.`;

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
  avisoFicticio: null,
  semente: 0,
};

export const AREA_ACESSIBILIDADE: ConfigAreaAnaliseTemporal & { area: 'acessibilidade' } = {
  area: 'acessibilidade',
  nome: 'Acessibilidade',
  indicadores: INDICADORES_ACESSIBILIDADE,
  labels: LABELS_ACESSIBILIDADE,
  abas: abasDaArea('acessibilidade'),
  textosEscola: textosComparacaoDaArea('Acessibilidade', 'acessibilidade'),
  textosMunicipio: textosMunicipioDaArea('Acessibilidade', 'acessibilidade'),
  textosComparacaoMultipla: textosComparacaoMultipla('Acessibilidade', 'acessibilidade'),
  seletorEscola: {
    grupo: 'Seletor de indicadores',
    rotulo: 'Indicadores de acessibilidade',
    dica: 'Todos marcados por padrão; o índice considera só os indicadores marcados (no mínimo 1), como rampas, elevador, pisos táteis e sala de atendimento especial.',
    erro: 'Selecione no mínimo 1 indicador.',
  },
  referenciaNaRedeDaEscola: true,
  avisoFicticio: avisoFicticio('acessibilidade', 'BE23', 'elevador'),
  semente: 1_000_003,
};

export const AREA_CONECTIVIDADE: ConfigAreaAnaliseTemporal & { area: 'conectividade' } = {
  area: 'conectividade',
  nome: 'Conectividade',
  indicadores: INDICADORES_CONECTIVIDADE,
  labels: LABELS_CONECTIVIDADE,
  abas: abasDaArea('conectividade'),
  textosEscola: textosComparacaoDaArea('Conectividade', 'conectividade'),
  textosMunicipio: textosMunicipioDaArea('Conectividade', 'conectividade'),
  textosComparacaoMultipla: textosComparacaoMultipla('Conectividade', 'conectividade'),
  seletorEscola: {
    grupo: 'Seletor de indicadores',
    rotulo: 'Indicadores de conectividade',
    dica: 'Todos marcados por padrão; o índice considera só os indicadores marcados (no mínimo 1), como internet, internet para alunos e para aprendizagem, banda larga, computadores, portáteis e tablets.',
    erro: 'Selecione no mínimo 1 indicador.',
  },
  referenciaNaRedeDaEscola: true,
  avisoFicticio: avisoFicticio('conectividade', 'BE24', 'tablet para alunos'),
  semente: 2_000_029,
};

/** Área da tela; cada rota de acessibilidade e conectividade fornece a sua. */
export const AREA_ANALISE_TEMPORAL = new InjectionToken<ConfigAreaAnaliseTemporal>(
  'AREA_ANALISE_TEMPORAL',
  { providedIn: 'root', factory: () => AREA_INFRAESTRUTURA },
);
