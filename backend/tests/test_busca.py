"""Normalização de busca, escape do LIKE e a migração que preenche name_search.

A migração roda com um Config() do alembic sem o alembic.ini: o fileConfig dele desligaria
os loggers da suíte.
"""

from __future__ import annotations

import sqlite3
from pathlib import Path

from app.busca import escapar_like, normalizar_busca, padrao_contem

BACKEND = Path(__file__).resolve().parents[1]


def test_normalizar_busca():
    assert normalizar_busca("  GOIÂNIA ") == "goiania"
    assert normalizar_busca("Goiânia") == normalizar_busca("goiania")
    assert normalizar_busca("Águas Lindas de Goiás") == "aguas lindas de goias"
    assert normalizar_busca("Aparecida de Goiânia") == "aparecida de goiania"


def test_like_escapa_curingas_do_usuario():
    assert escapar_like("100%") == "100\\%"
    assert escapar_like("a_b") == "a\\_b"
    assert escapar_like("c:\\x") == "c:\\\\x"
    assert padrao_contem(" Goiâ%nia ") == "%goia\\%nia%"


def test_migracao_preenche_name_search_das_linhas_existentes(tmp_path, monkeypatch):
    from alembic.config import Config

    from alembic import command
    from app.config import get_settings

    banco = tmp_path / "migracao.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{banco}")
    get_settings.cache_clear()
    try:
        config = Config()
        config.set_main_option("script_location", str(BACKEND / "alembic"))
        command.upgrade(config, "20260815_0005")

        with sqlite3.connect(banco) as conexao:
            conexao.executemany(
                "INSERT INTO municipalities (ibge_code, name, uf, electorate_2026, "
                "created_at, updated_at) VALUES (?, ?, 'GO', 0, '2026-01-01', '2026-01-01')",
                [("5208707", "Goiânia"), ("5200308", "Alexânia")],
            )

        command.upgrade(config, "head")
        with sqlite3.connect(banco) as conexao:
            linhas = dict(conexao.execute("SELECT ibge_code, name_search FROM municipalities"))
        assert linhas == {"5208707": "goiania", "5200308": "alexania"}

        command.downgrade(config, "20260815_0005")
        with sqlite3.connect(banco) as conexao:
            colunas = {linha[1] for linha in conexao.execute("PRAGMA table_info(municipalities)")}
        assert "name_search" not in colunas
    finally:
        get_settings.cache_clear()
