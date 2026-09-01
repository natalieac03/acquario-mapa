"""Os dois warehouses publicam um `final_status.json` e cada código procura o
seu ao lado do próprio .duckdb. Este teste trava o contrato da imagem Docker:
pastas separadas, guard de build cobrindo os quatro arquivos, defaults das
duas variáveis apontando para pastas distintas e o caminho antigo de emendas
preservado por symlink."""

from __future__ import annotations

import re
from pathlib import Path

DOCKERFILE = Path(__file__).resolve().parents[1] / "Dockerfile"

EMENDAS_DB = "/app/data/warehouse/emendas/acquario_rs.duckdb"
EMENDAS_STATUS = "/app/data/warehouse/emendas/final_status.json"
DESASTRES_DB = "/app/data/warehouse/desastres/acquario_desastres_rs.duckdb"
DESASTRES_STATUS = "/app/data/warehouse/desastres/final_status.json"
LEGADO_DB = "/app/data/warehouse/acquario_rs.duckdb"


def _dockerfile() -> str:
    return DOCKERFILE.read_text(encoding="utf-8")


def _env_default(text: str, name: str) -> str:
    match = re.search(rf"^\s*(?:ENV\s+)?{name}=(\S+)", text, re.MULTILINE)
    assert match, f"{name} sem default no Dockerfile"
    return match.group(1)


def test_build_guard_covers_both_warehouses() -> None:
    text = _dockerfile()
    for path in (EMENDAS_DB, EMENDAS_STATUS, DESASTRES_DB, DESASTRES_STATUS):
        assert re.search(rf"test -s {re.escape(path)}\b", text), path


def test_env_defaults_point_to_separate_folders() -> None:
    text = _dockerfile()
    emendas = _env_default(text, "TRANSFEREGOV_DUCKDB_PATH")
    desastres = _env_default(text, "DESASTRES_DUCKDB_PATH")
    assert emendas == EMENDAS_DB
    assert desastres == DESASTRES_DB
    # A razão de existirem duas pastas: o status de um nunca pode ser lido
    # como o status do outro.
    assert Path(emendas).parent != Path(desastres).parent


def test_legacy_emendas_path_is_preserved_by_symlink() -> None:
    text = _dockerfile()
    assert re.search(rf"ln -s emendas/acquario_rs\.duckdb {re.escape(LEGADO_DB)}\b", text)


def test_local_layout_when_present() -> None:
    """A pasta fica fora do git; quando existir, precisa seguir a disposição."""
    warehouse = DOCKERFILE.parent / "data" / "warehouse"
    if not warehouse.is_dir():
        return
    solto = [p.name for p in warehouse.iterdir() if p.is_file()]
    assert not solto, (
        f"arquivos soltos em data/warehouse (devem ir para emendas/ ou desastres/): {solto}"
    )
    for pasta in ("emendas", "desastres"):
        sub = warehouse / pasta
        if sub.is_dir():
            assert (sub / "final_status.json").is_file(), f"{pasta}/final_status.json ausente"
