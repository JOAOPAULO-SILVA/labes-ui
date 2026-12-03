"""Sobe a labes-api real (rotas, services e repositório da BE16/BE17) lendo um SQLite em
memória montado com os CSVs normalizados da DAD09 (docs/distorcao-idade-serie/evidencias).

Só para teste de integração local do front: não abre conexão com o warehouse PostgreSQL.
O SQLite substitui apenas o `_execute` do repositório, como a fixture dos testes do back.

Uso: uv run --project <labes-api> python servidor_tdi_local.py <labes-api> [porta]
"""
import csv
import hashlib
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

API = Path(sys.argv[1]).resolve()
PORTA = int(sys.argv[2]) if len(sys.argv) > 2 else 8000

for chave in ('DB_USER', 'DB_PASS', 'DB_NAME'):
    os.environ.setdefault(chave, 'local')
os.environ.setdefault('DB_HOST', 'localhost')
sys.path.insert(0, str(API))

import uvicorn  # noqa: E402
from sqlalchemy import create_engine, insert  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from main import app  # noqa: E402
from app.core.dependencies import get_distorcao_idade_serie_repository  # noqa: E402
from app.domain.distorcao_idade_serie import FONTE_TDI_URL, POR_CAMPO_INEP  # noqa: E402
from app.models.distorcao_idade_serie import (  # noqa: E402
    dim_municipio, fato_tdi_municipal, tdi_carga_municipal,
)
from app.repositories.distorcao_idade_serie_repository import (  # noqa: E402
    DistorcaoIdadeSerieRepository,
)

MUNICIPIOS = {
    1500107: 'Abaetetuba', 1500206: 'Acará', 1500602: 'Altamira', 1500800: 'Ananindeua',
    1501204: 'Baião', 1501402: 'Belém', 1501709: 'Bragança', 1501808: 'Breves',
    1502103: 'Cametá', 1502400: 'Castanhal', 1502905: 'Curuçá', 1503101: 'Gurupá',
    1503309: 'Igarapé-Miri', 1503804: 'Jacundá', 1504000: 'Limoeiro do Ajuru',
    1504604: 'Mocajuba', 1505205: 'Oeiras do Pará', 1505908: 'Porto de Moz',
    1506203: 'Salinópolis', 1507102: 'São Caetano de Odivelas', 1508001: 'Tomé-Açu',
    1508100: 'Tucuruí',
}
ANOS = (2022, 2023, 2024, 2025)
CARGA = datetime(2026, 11, 30, 12, 0, tzinfo=timezone.utc)  # data de carga simulada


class Linhas:
    def __init__(self, linhas):
        self.linhas = linhas

    def mappings(self):
        return self

    def first(self):
        return self.linhas[0] if self.linhas else None

    def __iter__(self):
        return iter(self.linhas)


class RepositorioSqlite(DistorcaoIdadeSerieRepository):
    def __init__(self, engine):
        self.engine = engine

    async def _execute(self, stmt):
        with self.engine.connect() as conn:
            return Linhas(conn.execute(stmt).mappings().all())


def montar_banco():
    engine = create_engine('sqlite://', poolclass=StaticPool,
                           connect_args={'check_same_thread': False})
    evidencias = API / 'docs/distorcao-idade-serie/evidencias'
    fatos = []
    for ano in ANOS:
        arquivo = evidencias / f'normalizado_{ano}.csv'
        sha = hashlib.sha256(arquivo.read_bytes()).hexdigest()
        with arquivo.open(encoding='utf-8-sig', newline='') as stream:
            for numero, r in enumerate(csv.DictReader(stream), start=10):  # planilha do INEP: dados a partir da linha 10
                marcador = r['valor'] == '--'
                co = int(r['codigo'])
                fatos.append({
                    'co_municipio': co, 'no_municipio': MUNICIPIOS[co], 'ano': ano,
                    'localizacao': r['localizacao'], 'dependencia': r['dependencia'],
                    'indicador': POR_CAMPO_INEP[r['campo']].campo_inep,
                    'taxa': None if marcador else r['valor'],  # texto, como a fixture do back
                    'disponibilidade': 'sem_taxa_publicada' if marcador else 'disponivel',
                    'valor_original': r['valor'], 'sha256': sha, 'origem': FONTE_TDI_URL,
                    'arquivo': f'TDI_{ano}_MUNICIPIOS.zip',
                    'planilha': f'TDI_MUNICIPIOS_{ano}.xlsx', 'linha': numero,
                })
    with engine.begin() as conn:
        conn.exec_driver_sql("ATTACH DATABASE ':memory:' AS gold")
        dim_municipio.create(conn)
        fato_tdi_municipal.create(conn)
        tdi_carga_municipal.create(conn)
        conn.execute(insert(dim_municipio),
                     [{'co_municipio': k, 'no_municipio': v} for k, v in MUNICIPIOS.items()])
        conn.execute(insert(fato_tdi_municipal), fatos)
        conn.execute(insert(tdi_carga_municipal),
                     [{'co_municipio': k, 'ano': a, 'carregado_em': CARGA}
                      for k in MUNICIPIOS for a in ANOS])
    print(f'SQLite local: {len(fatos)} células TDI de {len(MUNICIPIOS)} municípios', flush=True)
    return engine


repositorio = RepositorioSqlite(montar_banco())
app.dependency_overrides[get_distorcao_idade_serie_repository] = lambda: repositorio

if __name__ == '__main__':
    uvicorn.run(app, host='127.0.0.1', port=PORTA, log_level='warning')
