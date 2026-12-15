import { ConsultaAnualGastosResponse } from '../../../core/api/models/consulta-anual-gastos-response';
import { FiltrosGastosResponse } from '../../../core/api/models/filtros-gastos-response';
import { ValorGastoEducacao } from '../../../core/api/models/valor-gasto-educacao';
import {
  CLASSIFICACOES_EDUCACAO,
  ConsultaAnualGastosModel,
  ExerciciosGastosModel,
  ValorGastoModel,
} from '../models/gastos-educacao.models';
import { ErroComparacaoMunicipioModel } from '../models/infraestrutura.models';
import { mapComparacaoEscolaMunicipioErro } from './infraestrutura.mapper';

/** Exercícios do município, sem repetição e em ordem crescente. */
export function mapExerciciosGastos(
  dto: FiltrosGastosResponse,
  ficticio: boolean,
): ExerciciosGastosModel {
  const anos = [...new Set(dto.data.anos)].sort((a, b) => a - b);
  return { anos, ficticio };
}

/** `"0.00"` vira 0 (zero declarado); `null`, `sem_informacao` ou texto inválido viram `null`. */
function mapValor(dto: ValorGastoEducacao): ValorGastoModel {
  const numero = dto.valor === null ? NaN : Number(dto.valor);
  const valor = dto.estado === 'disponivel' && Number.isFinite(numero) ? numero : null;
  return { conta: dto.conta, classificacao: CLASSIFICACOES_EDUCACAO[dto.conta], valor };
}

export function mapConsultaAnualGastos(
  dto: ConsultaAnualGastosResponse,
  ficticio: boolean,
): ConsultaAnualGastosModel {
  const d = dto.data;
  return {
    municipio: { codigo: d.municipio.co_municipio, nome: d.municipio.no_municipio },
    ano: d.filtros.ano,
    // O OpenAPI marca nome, anexo e unidade como opcionais (têm valor fixo no back).
    fonte: {
      nome: d.fonte.nome ?? 'DCA/Siconfi',
      anexo: d.fonte.anexo ?? 'I-E',
      dataCarga: d.fonte.data_carga,
    },
    estagio: d.estagio,
    recorteContabil: d.recorte_contabil,
    unidade: d.unidade ?? 'BRL',
    total: mapValor(d.total_educacao),
    subfuncoes: d.subfuncoes.map((s) => {
      const base = mapValor(s);
      // A participação só vale se a subfunção tem valor (a API já zera o resto em `null`).
      const participacao =
        base.valor !== null && Number.isFinite(s.participacao_percentual)
          ? s.participacao_percentual
          : null;
      return { ...base, participacao };
    }),
    ficticio,
  };
}

/** Mesmos códigos e textos das demais consultas municipais (404 = município não encontrado). */
export function mapErroGastos(erro: unknown): ErroComparacaoMunicipioModel {
  return mapComparacaoEscolaMunicipioErro(erro, 'municipio');
}
