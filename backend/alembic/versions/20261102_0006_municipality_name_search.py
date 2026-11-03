"""Busca de município sem acento: coluna municipalities.name_search.

Revision ID: 20261102_0006
Revises: 20260815_0005
Create Date: 2026-11-02

O preenchimento das linhas existentes roda em Python (não em SQL), para
valer igual em SQLite e PostgreSQL: nenhum dos dois tem remoção de acento
portátil. A normalização é copiada aqui de propósito, em vez de importada de
app.busca: migração congela o comportamento da época em que foi escrita.
"""

import unicodedata

import sqlalchemy as sa

from alembic import op

revision = "20261102_0006"
down_revision = "20260815_0005"
branch_labels = None
depends_on = None


def _normalizar(texto: str) -> str:
    decomposto = unicodedata.normalize("NFKD", texto)
    return "".join(c for c in decomposto if not unicodedata.combining(c)).casefold().strip()


def upgrade() -> None:
    op.add_column("municipalities", sa.Column("name_search", sa.String(160), nullable=True))
    op.create_index("ix_municipalities_name_search", "municipalities", ["name_search"])

    municipios = sa.table(
        "municipalities",
        sa.column("ibge_code", sa.String),
        sa.column("name", sa.String),
        sa.column("name_search", sa.String),
    )
    conexao = op.get_bind()
    linhas = conexao.execute(sa.select(municipios.c.ibge_code, municipios.c.name)).all()
    for ibge_code, nome in linhas:
        conexao.execute(
            municipios.update()
            .where(municipios.c.ibge_code == ibge_code)
            .values(name_search=_normalizar(nome or ""))
        )


def downgrade() -> None:
    op.drop_index("ix_municipalities_name_search", table_name="municipalities")
    op.drop_column("municipalities", "name_search")
