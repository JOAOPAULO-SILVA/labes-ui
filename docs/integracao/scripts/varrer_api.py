"""Varre a BE16/BE17 locais com todas as combinações reais e confere a consistência entre elas.

- BE17: 22 municípios × 6 dependências × 3 localizações × 17 indicadores, período 2022–2025.
- BE16: os mesmos recortes, ano a ano; a taxa de cada medida tem de ser a do ponto da BE17.
Também testa os erros que o front trata (404, 422) e o CORS para o front local.
Saída: JSON com contagens e a lista de problemas encontrados.
"""
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8000'
ROTA = f'{BASE}/distorcao-idade-serie'


def get(url, origem=None):
    req = urllib.request.Request(url, headers={'Accept': 'application/json',
                                               **({'Origin': origem} if origem else {})})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.loads(r.read()), dict(r.headers)
    except urllib.error.HTTPError as e:
        corpo = e.read()
        try:
            corpo = json.loads(corpo)
        except ValueError:
            corpo = corpo.decode(errors='replace')
        return e.code, corpo, dict(e.headers)


filtros = get(f'{ROTA}/filtros')[1]['data']
municipios = [m['co_municipio'] for m in filtros['municipios']]
indicadores = [(i['chave'], i['etapa']) for i in filtros['indicadores']]
deps, locs, anos = filtros['dependencias'], filtros['localizacoes'], filtros['anos']

problemas = []
estados = Counter()
status_be17 = Counter()
zeros = []
serie_por_chave = {}


def be17(args):
    co, dep, loc, (chave, etapa) = args
    q = urllib.parse.urlencode(dict(ano_inicio=anos[0], ano_fim=anos[-1], dependencia=dep,
                                    localizacao=loc, etapa=etapa, serie=chave))
    return args, get(f'{ROTA}/municipios/{co}/serie-temporal?{q}')


combinacoes = [(co, d, l, i) for co in municipios for d in deps for l in locs for i in indicadores]
with ThreadPoolExecutor(8) as pool:
    for (co, dep, loc, (chave, _)), (status, corpo, _h) in pool.map(be17, combinacoes):
        status_be17[status] += 1
        if status != 200:
            problemas.append({'rota': 'BE17', 'recorte': [co, dep, loc, chave], 'status': status,
                              'corpo': corpo})
            continue
        d = corpo['data']
        if [p['ano'] for p in d['serie']] != list(range(anos[0], anos[-1] + 1)):
            problemas.append({'rota': 'BE17', 'recorte': [co, dep, loc, chave],
                              'problema': 'anos fora de ordem ou faltando'})
        for p in d['serie']:
            t = p['taxa']
            estados[t['estado']] += 1
            if t['estado'] == 'disponivel' and t['taxa_percentual'] == 0:
                zeros.append([co, dep, loc, chave, p['ano']])
            serie_por_chave[(co, dep, loc, chave, p['ano'])] = (t['estado'], t['taxa_percentual'])
        ini, fim = d['serie'][0]['taxa'], d['serie'][-1]['taxa']
        esperado = 'disponivel' if ini['estado'] == fim['estado'] == 'disponivel' else 'indisponivel'
        if d['variacao']['estado'] != esperado:
            problemas.append({'rota': 'BE17', 'recorte': [co, dep, loc, chave],
                              'problema': 'estado da variação incoerente com os extremos',
                              'variacao': d['variacao']})


def be16(args):
    co, ano, dep, loc = args
    q = urllib.parse.urlencode(dict(ano=ano, dependencia=dep, localizacao=loc))
    return args, get(f'{ROTA}/municipios/{co}?{q}')


status_be16 = Counter()
divergencias = 0
with ThreadPoolExecutor(8) as pool:
    for (co, ano, dep, loc), (status, corpo, _h) in pool.map(
            be16, [(co, a, d, l) for co in municipios for a in anos for d in deps for l in locs]):
        status_be16[status] += 1
        if status != 200:
            problemas.append({'rota': 'BE16', 'recorte': [co, ano, dep, loc], 'status': status,
                              'corpo': corpo})
            continue
        for t in corpo['data']['taxas']:
            be17_valor = serie_por_chave.get((co, dep, loc, t['indicador'], ano))
            if be17_valor != (t['estado'], t['taxa_percentual']):
                divergencias += 1
                if divergencias <= 10:
                    problemas.append({'rota': 'BE16×BE17', 'recorte': [co, ano, dep, loc, t['indicador']],
                                      'be16': [t['estado'], t['taxa_percentual']], 'be17': be17_valor})

# Erros que o front trata.
casos_erro = {
    'municipio_fora_da_dimensao': f'{ROTA}/municipios/1599999/serie-temporal?ano_inicio=2022&ano_fim=2025&etapa=fundamental&serie=fundamental_total',
    'intervalo_de_um_ano': f'{ROTA}/municipios/1500107/serie-temporal?ano_inicio=2024&ano_fim=2024&etapa=fundamental&serie=fundamental_total',
    'etapa_incompativel': f'{ROTA}/municipios/1500107/serie-temporal?ano_inicio=2022&ano_fim=2025&etapa=medio&serie=fundamental_total',
    'serie_fora_do_catalogo': f'{ROTA}/municipios/1500107/serie-temporal?ano_inicio=2022&ano_fim=2025&etapa=fundamental&serie=xyz',
    'ano_fora_da_faixa': f'{ROTA}/municipios/1500107/serie-temporal?ano_inicio=2021&ano_fim=2025&etapa=fundamental&serie=fundamental_total',
    'visao_geral_municipio_inexistente': f'{ROTA}/municipios/1599999',
}
erros = {nome: {'status': s, 'corpo': c} for nome, (s, c, _h) in
         ((n, get(u)) for n, u in casos_erro.items())}

# CORS: o navegador do front local manda Origin http://localhost:4200.
cors = {}
for origem in ('http://localhost:4200', 'http://127.0.0.1:4200', 'https://exemplo-preview.vercel.app'):
    _s, _c, h = get(f'{ROTA}/filtros', origem)
    cors[origem] = h.get('access-control-allow-origin') or h.get('Access-Control-Allow-Origin')

print(json.dumps({
    'combinacoes_be17': len(combinacoes), 'status_be17': status_be17,
    'status_be16': status_be16, 'estados_pontos_be17': estados,
    'zeros_disponiveis': len(zeros), 'exemplo_zero': zeros[:3],
    'divergencias_be16_be17': divergencias, 'erros': erros, 'cors': cors,
    'problemas': problemas[:40], 'total_problemas': len(problemas),
}, ensure_ascii=False, indent=1, default=str))
