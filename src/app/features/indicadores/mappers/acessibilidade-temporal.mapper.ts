/**
 * BE23 → models da análise temporal (os mesmos da BE13), para a aba "Análise por Escola" de
 * acessibilidade (FE27) usar as telas da infraestrutura.
 *
 * O que a BE23 não traz recebe o valor neutro, sem inventar regra:
 * - `municipio` do topo: o município histórico do último ano com vínculo (a tela usa o de cada
 *   ponto, em `municipio_referencia`);
 * - `cobertura_indicadores_reduzida`: `false`, porque a BE23 não define cobertura mínima;
 * - `quantidade_escolas_referencia` da composição: válidos + sem dados, o denominador de pares.
 */
import {
  ComparacaoAcessibilidadeResponseDto,
  ComposicaoIndicadorAcessibilidadeDto,
  PontoComparacaoAcessibilidadeDto,
} from '../models/acessibilidade-temporal.contrato';
import {
  ComparacaoEscolaMunicipioModel,
  ComposicaoMunicipalIndicadorModel,
  PontoComparacaoMunicipioModel,
} from '../models/infraestrutura.models';

const MUNICIPIO_SEM_NOME = 'Município não informado';

function municipioDoPonto(
  ponto: PontoComparacaoAcessibilidadeDto,
): { co_municipio: number; no_municipio: string } | null {
  const m = ponto.municipio_referencia;
  return m
    ? { co_municipio: m.co_municipio, no_municipio: m.no_municipio ?? MUNICIPIO_SEM_NOME }
    : null;
}

function lerComposicaoEscola(
  composicao: Record<string, number | null>,
): Record<string, 0 | 1 | null> {
  return Object.fromEntries(
    Object.entries(composicao).map(([chave, valor]) => [
      chave,
      valor === null ? null : valor > 0 ? 1 : 0,
    ]),
  );
}

function lerComposicaoMunicipal(
  composicao: Record<string, ComposicaoIndicadorAcessibilidadeDto> | null,
): Record<string, ComposicaoMunicipalIndicadorModel> | null {
  if (!composicao) return null;
  return Object.fromEntries(
    Object.entries(composicao).map(([chave, item]) => [
      chave,
      {
        quantidade_presentes: item.quantidade_presentes,
        quantidade_validos: item.quantidade_validos,
        quantidade_sem_dados: item.quantidade_sem_dados,
        quantidade_escolas_referencia: item.quantidade_validos + item.quantidade_sem_dados,
        percentual_presentes: item.percentual_presentes,
        cobertura_percentual: item.cobertura_percentual,
      },
    ]),
  );
}

function mapPonto(ponto: PontoComparacaoAcessibilidadeDto): PontoComparacaoMunicipioModel {
  return {
    ano: ponto.ano,
    situacao: ponto.situacao,
    indice_escola_percentual: ponto.indice_escola_percentual,
    media_municipal_percentual: ponto.media_municipal_percentual,
    diferenca_pontos_percentuais: ponto.diferenca_pontos_percentuais,
    quantidade_indicadores_presentes: ponto.quantidade_indicadores_presentes,
    quantidade_indicadores_validos: ponto.quantidade_indicadores_validos,
    total_indicadores: ponto.total_indicadores,
    // Sem registro da escola no ano, a BE23 manda 0; a tela trata a lacuna como "sem dados".
    cobertura_indicadores_percentual: ponto.registro_historico_disponivel
      ? ponto.cobertura_indicadores_percentual
      : null,
    quantidade_pares_validos: ponto.quantidade_pares_validos,
    denominador_pares: ponto.denominador_pares,
    cobertura_pares_percentual: ponto.cobertura_pares_percentual,
    municipio_referencia: municipioDoPonto(ponto),
    registro_historico_disponivel: ponto.registro_historico_disponivel,
    cobertura_indicadores_reduzida: false,
    composicao_escola: lerComposicaoEscola(ponto.composicao_escola),
    composicao_municipal: lerComposicaoMunicipal(ponto.composicao_municipal),
  };
}

export function mapComparacaoAcessibilidadeResponse(
  dto: ComparacaoAcessibilidadeResponseDto,
): ComparacaoEscolaMunicipioModel {
  const { escola, filtros, metodologia, serie } = dto.data;
  const municipio = [...serie]
    .reverse()
    .map(municipioDoPonto)
    .find((m) => m !== null) ?? { co_municipio: 0, no_municipio: MUNICIPIO_SEM_NOME };

  return {
    filtros: {
      rede_ensino: [...filtros.rede_ensino],
      ano_inicio: filtros.ano_inicio,
      ano_fim: filtros.ano_fim,
    },
    escola: { co_entidade: escola.co_entidade, no_entidade: escola.no_entidade },
    municipio,
    metodologia: {
      versao: metodologia.versao,
      homologada: metodologia.homologada,
      anos: [...metodologia.anos],
      indicadores: [...metodologia.indicadores],
      total_indicadores: metodologia.total_indicadores,
      cobertura_minima_percentual: null,
      observacao: metodologia.regra_indicadores_quantitativos,
      avisos: [...metodologia.avisos],
    },
    serie: serie.map(mapPonto),
  };
}
