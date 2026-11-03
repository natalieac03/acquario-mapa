"""Entrada de `python -m app.cli`.

prog="cli.py" fixo: o argparse tiraria o nome de argv[0] ("__main__.py"), e a ajuda deve
continuar dizendo "cli.py".
"""

from app.cli import main

main(prog="cli.py")
