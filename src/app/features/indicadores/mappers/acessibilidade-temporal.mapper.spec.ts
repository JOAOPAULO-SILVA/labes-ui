import { describe, expect, it } from 'vitest';

import amostra from '../mocks/amostra-be23-acessibilidade-escola.json';
import {
  ComparacaoAcessibilidadeResponseDto,
  PontoComparacaoAcessibilidadeDto,
} from '../models/acessibilidade-temporal.contrato';
import { INDICADORES_ACESSIBILIDADE } from '../utils/area-analise-temporal';
import { mapComparacaoAcessibilidadeResponse } from './acessibilidade-temporal.mapper';

/** Resposta real da BE23 (banco local, 24/12/2026): EMEF Coronel Raimundo Leão, Cametá. */
const BE23 = amostra as ComparacaoAcessibilidadeResponseDto;

describe('mapComparacaoAcessibilidadeResponse (BE23)', () => {
  it('mapeia a resposta real para o model da BE13', () => {
    const c = mapComparacaoAcessibilidadeResponse(BE23);
    expect(c.escola).toEqual({
      co_entidade: 15068293,
      no_entidade: 'E M E F CORONEL RAIMUNDO LEAO',
    });
    expect(c.filtros).toEqual({ rede_ensino: ['Municipal'], ano_inicio: 2023, ano_fim: 2025 });
    // Sem `municipio` no topo da BE23: vem do último ano com vínculo histórico.
    expect(c.municipio).toEqual({ co_municipio: 1502103, no_municipio: 'Cametá' });
    expect(c.metodologia.indicadores).toEqual([...INDICADORES_ACESSIBILIDADE]);
    expect(c.metodologia.cobertura_minima_percentual).toBeNull();
    expect(c.serie.map((p) => p.ano)).toEqual([2023, 2024, 2025]);
    expect(c.serie.map((p) => p.indice_escola_percentual)).toEqual([28.57, 35.71, 28.57]);
    expect(c.serie.map((p) => p.media_municipal_percentual)).toEqual([11.99, 11.18, 11.44]);
  });

  it('completa o que a BE23 não traz sem inventar regra', () => {
    const [p2023] = mapComparacaoAcessibilidadeResponse(BE23).serie;
    expect(p2023.cobertura_indicadores_reduzida).toBe(false);
    expect(p2023.composicao_municipal?.['in_acessibilidade_rampas']).toEqual({
      quantidade_presentes: 56,
      quantidade_validos: 197,
      quantidade_sem_dados: 1,
      quantidade_escolas_referencia: 198,
      percentual_presentes: 28.43,
      cobertura_percentual: 99.49,
    });
    expect(p2023.composicao_escola['qt_salas_utilizadas_acessiveis']).toBe(1);
    expect(p2023.composicao_escola['in_reserva_pcd']).toBeNull();
  });

  it('trata o município histórico indisponível e o ano sem registro', () => {
    const base = BE23.data.serie[0];
    const semMunicipio: PontoComparacaoAcessibilidadeDto = {
      ...base,
      situacao: 'municipio_historico_indisponivel',
      municipio_referencia: null,
      municipio_historico_disponivel: false,
      media_municipal_percentual: null,
      diferenca_pontos_percentuais: null,
      composicao_municipal: null,
    };
    const semRegistro: PontoComparacaoAcessibilidadeDto = {
      ...base,
      ano: 2024,
      situacao: 'escola_sem_dados',
      registro_historico_disponivel: false,
      municipio_referencia: null,
      cobertura_indicadores_percentual: 0,
      indice_escola_percentual: null,
      composicao_escola: Object.fromEntries(INDICADORES_ACESSIBILIDADE.map((i) => [i, null])),
    };
    const c = mapComparacaoAcessibilidadeResponse({
      ...BE23,
      data: { ...BE23.data, serie: [semMunicipio, semRegistro] },
    });
    expect(c.serie[0].situacao).toBe('municipio_historico_indisponivel');
    expect(c.serie[0].municipio_referencia).toBeNull();
    expect(c.serie[0].composicao_municipal).toBeNull();
    // Sem registro no ano, a cobertura 0 da BE23 vira "sem dados".
    expect(c.serie[1].cobertura_indicadores_percentual).toBeNull();
    expect(c.municipio.co_municipio).toBe(0);
  });
});
