"""Comandos de administração: `python -m app.cli <comando>`."""

from __future__ import annotations

import argparse

from app import candidata

from .cadastros import import_campaign_registration_demo
from .espectro import (
    SPECTRUM_SCHEMA_VERSIONS,
    import_party_spectrum,
    read_spectrum_score,
    spectrum_block,
)
from .ibge import import_ibge_indicators
from .manutencao import REVOKED_RETENTION_DAYS, purge_registrations, purge_sessions
from .municipios import seed_municipalities
from .tse import import_tse_history
from .usuarios import create_user, read_password, set_password

__all__ = [
    "REVOKED_RETENTION_DAYS",
    "SPECTRUM_SCHEMA_VERSIONS",
    "build_parser",
    "create_user",
    "import_campaign_registration_demo",
    "import_ibge_indicators",
    "import_party_spectrum",
    "import_tse_history",
    "main",
    "purge_registrations",
    "purge_sessions",
    "read_password",
    "read_spectrum_score",
    "seed_municipalities",
    "set_password",
    "spectrum_block",
]


def build_parser(prog: str | None = None) -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog=prog, description=f"Administração do painel {candidata.MARCA}"
    )
    subparsers = parser.add_subparsers(required=True)

    user_parser = subparsers.add_parser("create-user", help="Cria um usuário")
    user_parser.add_argument("--email", required=True)
    user_parser.add_argument("--name", required=True)
    user_parser.add_argument(
        "--role",
        choices=("admin", "coordinator", "analyst", "field"),
        default="analyst",
    )
    user_parser.add_argument(
        "--password-env",
        help="Lê a senha de uma variável de ambiente em vez do terminal.",
    )
    user_parser.set_defaults(handler=create_user)

    admin_parser = subparsers.add_parser("create-admin", help="Cria o primeiro administrador")
    admin_parser.add_argument("--email", required=True)
    admin_parser.add_argument("--name", required=True)
    admin_parser.add_argument("--password-env")
    admin_parser.set_defaults(handler=create_user, role="admin")

    password_parser = subparsers.add_parser(
        "set-password", help="Redefine a senha e revoga as sessões do usuário"
    )
    password_parser.add_argument("--email", required=True)
    password_parser.add_argument("--password-env")
    password_parser.set_defaults(handler=set_password)

    seed_parser = subparsers.add_parser(
        "seed-municipalities", help="Sincroniza o JSON TSE/IBGE validado"
    )
    seed_parser.add_argument("--file", required=True)
    seed_parser.set_defaults(handler=seed_municipalities)

    indicators_parser = subparsers.add_parser(
        "import-ibge-indicators",
        help="Importa o snapshot socioeconômico municipal validado",
    )
    indicators_parser.add_argument("--file", required=True)
    indicators_parser.set_defaults(handler=import_ibge_indicators)

    history_parser = subparsers.add_parser(
        "import-tse-history",
        help="Importa o histórico municipal oficial de Presidente e Governador",
    )
    history_parser.add_argument("--file", required=True)
    history_parser.set_defaults(handler=import_tse_history)

    registration_parser = subparsers.add_parser(
        "import-registration-demo",
        help="Importa a demonstração sintética de cadastros geocodificados",
    )
    registration_parser.add_argument("--file", required=True)
    registration_parser.set_defaults(handler=import_campaign_registration_demo)

    spectrum_parser = subparsers.add_parser(
        "import-party-spectrum",
        help="Importa o espectro ideológico dos partidos por onda do survey",
    )
    spectrum_parser.add_argument("--file", required=True)
    spectrum_parser.set_defaults(handler=import_party_spectrum)

    purge_parser = subparsers.add_parser(
        "purge-sessions", help="Remove sessões expiradas ou revogadas"
    )
    purge_parser.set_defaults(handler=purge_sessions)

    purge_registrations_parser = subparsers.add_parser(
        "purge-registrations",
        help="Apaga cadastros com retenção vencida e revogados há mais de 30 dias",
    )
    purge_registrations_parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Só conta o que seria apagado; não altera nada.",
    )
    purge_registrations_parser.set_defaults(handler=purge_registrations)
    return parser


def main(prog: str | None = None) -> None:
    args = build_parser(prog).parse_args()
    args.handler(args)
