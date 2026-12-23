/**
 * Regiões Geográficas Imediatas (IBGE, Divisão Regional do Brasil 2017) dos 22 municípios do
 * SIE, como no mapa da DAD15 (#114, `docs/gastos-educacao/municipios_regioes_ibge.csv` do
 * labes-api). Os pares regionais são só os municípios do SIE: cinco municípios ficam sem par.
 * Usado apenas pelos dados simulados (FE24, FE25 e FE26); com a API, a região vem do back.
 */
const REGIOES: Readonly<Record<number, string>> = {
  1500206: 'Belém',
  1500800: 'Belém',
  1501402: 'Belém',
  1507102: 'Belém',
  1508001: 'Belém',
  1502103: 'Cametá',
  1504000: 'Cametá',
  1504604: 'Cametá',
  1505205: 'Cametá',
  1500107: 'Abaetetuba',
  1503309: 'Abaetetuba',
  1502400: 'Castanhal',
  1502905: 'Castanhal',
  1501709: 'Bragança',
  1506203: 'Capanema',
  1503804: 'Marabá',
  1501204: 'Tucuruí',
  1508100: 'Tucuruí',
  1500602: 'Altamira',
  1505908: 'Almeirim - Porto de Moz',
  1501808: 'Breves',
  1503101: 'Breves',
};

/** Códigos IBGE das regiões imediatas acima (DAD15, `co_regiao_imediata`). */
const CODIGOS_REGIOES: Readonly<Record<string, string>> = {
  Belém: '150001',
  Cametá: '150002',
  Abaetetuba: '150003',
  Castanhal: '150004',
  Bragança: '150005',
  Capanema: '150006',
  Marabá: '150009',
  Tucuruí: '150011',
  Altamira: '150018',
  'Almeirim - Porto de Moz': '150019',
  Breves: '150020',
};

/** Nome da região imediata do município, ou `null` fora do SIE. */
export const regiaoImediata = (coMunicipio: number): string | null => REGIOES[coMunicipio] ?? null;

/** Código IBGE da região imediata do município, ou `null` fora do SIE. */
export function codigoRegiaoImediata(coMunicipio: number): string | null {
  const regiao = regiaoImediata(coMunicipio);
  return regiao === null ? null : (CODIGOS_REGIOES[regiao] ?? null);
}

/** Demais municípios do SIE na mesma região, em ordem crescente de código (exclui o próprio). */
export function paresRegionais(coMunicipio: number): number[] {
  const regiao = regiaoImediata(coMunicipio);
  if (regiao === null) return [];
  return Object.keys(REGIOES)
    .map(Number)
    .filter((co) => co !== coMunicipio && REGIOES[co] === regiao)
    .sort((a, b) => a - b);
}

/** Todos os municípios do SIE com região conhecida, em ordem crescente de código. */
export const MUNICIPIOS_COM_REGIAO: readonly number[] = Object.keys(REGIOES)
  .map(Number)
  .sort((a, b) => a - b);
