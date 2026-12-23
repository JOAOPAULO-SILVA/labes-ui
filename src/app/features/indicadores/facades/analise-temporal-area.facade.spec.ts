import { firstValueFrom, of } from 'rxjs';
import { describe, expect, it } from 'vitest';

import { EscolaBuscaModel } from '../models/infraestrutura.models';
import { AREA_ACESSIBILIDADE } from '../utils/area-analise-temporal';
import { AnaliseTemporalFicticiaFacade } from './analise-temporal-area.facade';
import { InfraestruturaFacade } from './infraestrutura.facade';

const ESCOLA: EscolaBuscaModel = {
  co_entidade: 15012345,
  nome: 'EMEF Exemplo',
  municipio: 'Belém',
  codigoMunicipio: 1501402,
  dependencia: 'Municipal',
  localizacao: null,
};

const criar = (anos: number[] = []) =>
  new AnaliseTemporalFicticiaFacade(
    AREA_ACESSIBILIDADE,
    { listarFiltros: () => of({ anos, metricas: [], municipios: [] }) },
    { listarEscolasParaBusca: () => of([ESCOLA]) } as unknown as InfraestruturaFacade,
    0,
  );

describe('AnaliseTemporalFicticiaFacade', () => {
  it('usa os anos do /filtros da área e, sem eles, os anos fictícios', async () => {
    expect((await firstValueFrom(criar([2023, 2024]).listarFiltros())).anos).toEqual([2023, 2024]);
    expect((await firstValueFrom(criar().listarFiltros())).anos).toEqual([2022, 2023, 2024, 2025]);
  });

  it('gera a comparação da escola com os indicadores da área', async () => {
    const comparacao = await firstValueFrom(criar().obterComparacaoEscolaMunicipio(15012345));
    expect(comparacao.escola.no_entidade).toBe('EMEF Exemplo');
    expect(comparacao.municipio.no_municipio).toBe('Belém');
    expect(comparacao.metodologia.indicadores).toEqual([...AREA_ACESSIBILIDADE.indicadores]);
  });

  it('escola ou município fora do catálogo viram not_found', async () => {
    await expect(firstValueFrom(criar().obterComparacaoEscolaMunicipio(1))).rejects.toMatchObject({
      codigo: 'not_found',
    });
    await expect(
      firstValueFrom(
        criar().obterVisaoTemporalMunicipio(9999999, {
          rede_ensino: [],
          ano_inicio: 2022,
          ano_fim: 2025,
          indicadores: ['in_acessibilidade_rampas'],
        }),
      ),
    ).rejects.toMatchObject({ codigo: 'not_found' });
  });

  it('a visão Município usa o nome do município do catálogo', async () => {
    const visao = await firstValueFrom(
      criar().obterVisaoTemporalMunicipio(1501402, {
        rede_ensino: [],
        ano_inicio: 2022,
        ano_fim: 2025,
        indicadores: ['in_acessibilidade_rampas'],
      }),
    );
    expect(visao.municipio).toEqual({ co_municipio: 1501402, no_municipio: 'Belém' });
    expect(visao.serie).toHaveLength(4);
  });
});
