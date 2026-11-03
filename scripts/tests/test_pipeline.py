"""Pipeline de ponta a ponta sobre os fixtures sintéticos do TSE.

Para cada fixture: gera os arquivos numa pasta temporária, roda o processador de verdade (o mesmo
do gerar_dados.sh) e confere a saída com o `--check` do próprio fixture, que calcula o esperado a
partir das tabelas do fixture, sem reaproveitar nada do processador. O --check também tem de
REPROVAR uma saída com um voto adulterado, senão não prova nada.
O --expected-municipalities é lido da electorate-fixture.json gerada: `rounds` e `multiyear` têm
um município; `sections` e `party_votes` têm dois de propósito (agregação entre municípios e
cobertura parcial). Depois: a escrita atômica de scripts/arquivos.py (saídas 0644, nenhum
temporário sobrando; um diretório no lugar do destino força a falha do os.replace) e a leitura
comum de tse_io.
Rodar a partir da raiz do projeto: python -m pytest scripts/tests/test_pipeline.py
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parents[2]
TESTES = RAIZ / "scripts" / "tests"
PROCESSADOR_SECOES = RAIZ / "scripts" / "process_tse_sections.py"
PROCESSADOR_MUNICIPAL = RAIZ / "scripts" / "process_tse_municipal.py"


def rodar(*args: str | Path) -> subprocess.CompletedProcess[str]:
    resultado = subprocess.run(
        [sys.executable, *map(str, args)],
        cwd=RAIZ,
        capture_output=True,
        text=True,
        check=False,
    )
    assert resultado.returncode == 0, (
        f"falhou: {' '.join(map(str, args))}\n"
        f"--- stdout ---\n{resultado.stdout}\n--- stderr ---\n{resultado.stderr}"
    )
    return resultado


def municipios_da_fixture(pasta: Path) -> str:
    dados = json.loads((pasta / "electorate-fixture.json").read_text(encoding="utf-8"))
    return str(len(dados["municipalities"]))


def test_rounds(tmp_path: Path) -> None:
    fixture = TESTES / "rounds_fixture.py"
    rodar(fixture, "--target", tmp_path)
    saida = tmp_path / "out"
    rodar(
        PROCESSADOR_SECOES,
        "--sections-dir", tmp_path,
        "--places-file", f"2022={tmp_path / 'eleitorado_local_votacao.zip'}",
        "--electorate-file", tmp_path / "electorate-fixture.json",
        "--output-dir", saida,
        "--years", "2022",
        "--expected-municipalities", municipios_da_fixture(tmp_path),
    )
    rodar(fixture, "--check", saida)


def test_multiyear(tmp_path: Path) -> None:
    fixture = TESTES / "multiyear_fixture.py"
    rodar(fixture, "--target", tmp_path)
    saida = tmp_path / "out"
    rodar(
        PROCESSADOR_SECOES,
        "--sections-dir", tmp_path,
        "--places-file", f"2022={tmp_path / 'eleitorado_local_votacao_2022.zip'}",
        "--places-file", f"2024={tmp_path / 'eleitorado_local_votacao_2024.zip'}",
        "--electorate-file", tmp_path / "electorate-fixture.json",
        "--candidates-dir", tmp_path / "cand",
        "--output-dir", saida,
        "--years", "2022", "2024",
        "--expected-municipalities", municipios_da_fixture(tmp_path),
    )
    rodar(fixture, "--check", saida)


def test_sections(tmp_path: Path) -> None:
    fixture = TESTES / "sections_fixture.py"
    rodar(fixture, "--output-dir", tmp_path)
    saida = tmp_path / "out"
    rodar(
        PROCESSADOR_SECOES,
        "--sections-dir", tmp_path,
        "--places-file", tmp_path / "eleitorado_local_votacao.zip",
        "--electorate-file", tmp_path / "electorate-fixture.json",
        "--output-dir", saida,
        "--years", "2022",
        "--expected-municipalities", municipios_da_fixture(tmp_path),
    )
    rodar(fixture, "--check", saida)


def test_party_votes(tmp_path: Path) -> None:
    fixture = TESTES / "party_votes_fixture.py"
    rodar(fixture, "--output-dir", tmp_path)
    saida = tmp_path / "party-votes.json"
    rodar(
        PROCESSADOR_MUNICIPAL,
        "--input-dir", tmp_path,
        "--electorate-file", tmp_path / "electorate-fixture.json",
        "--output", saida,
        "--expected-municipalities", municipios_da_fixture(tmp_path),
    )
    rodar(fixture, "--check", saida)


@pytest.mark.parametrize("nome", ["sections", "party_votes"])
def test_check_reprova_saida_adulterada(tmp_path: Path, nome: str) -> None:
    if nome == "sections":
        test_sections(tmp_path)
        alvo = tmp_path / "out" / "votes-2022-1-1.json"
        dados = json.loads(alvo.read_text(encoding="utf-8"))
        local = next(iter(dados["votes"]))
        sigla = next(iter(dados["votes"][local]))
        dados["votes"][local][sigla] += 1
        argumento = tmp_path / "out"
    else:
        test_party_votes(tmp_path)
        alvo = tmp_path / "party-votes.json"
        dados = json.loads(alvo.read_text(encoding="utf-8"))
        municipio = next(iter(dados["contests"][0]["municipalities"].values()))
        sigla = next(iter(municipio["votes"]))
        municipio["votes"][sigla] += 1
        argumento = alvo
    alvo.write_text(json.dumps(dados), encoding="utf-8")

    resultado = subprocess.run(
        [sys.executable, str(TESTES / f"{nome}_fixture.py"), "--check", str(argumento)],
        cwd=RAIZ,
        capture_output=True,
        text=True,
        check=False,
    )
    assert resultado.returncode != 0
    assert "FALHOU" in resultado.stdout


sys.path.insert(0, str(RAIZ / "scripts"))
from arquivos import escrever_atomico  # noqa: E402


def test_saidas_do_processador_sao_publicadas_com_0644(tmp_path: Path) -> None:
    test_sections(tmp_path)
    saidas = sorted((tmp_path / "out").glob("*.json"))
    assert saidas
    for saida in saidas:
        assert saida.stat().st_mode & 0o777 == 0o644, saida.name
    assert not list((tmp_path / "out").glob(".*.tmp"))


def test_escrita_atomica_troca_conteudo_e_publica_0644(tmp_path: Path) -> None:
    destino = tmp_path / "saida.json"
    destino.write_text("antigo", encoding="utf-8")
    destino.chmod(0o600)
    escrever_atomico(b'{"novo": true}\n', destino)
    assert destino.read_bytes() == b'{"novo": true}\n'
    assert destino.stat().st_mode & 0o777 == 0o644
    assert sorted(p.name for p in tmp_path.iterdir()) == ["saida.json"]


def test_escrita_atomica_falha_sem_deixar_temporario(tmp_path: Path) -> None:
    destino = tmp_path / "ocupado.json"
    destino.mkdir()
    with pytest.raises(OSError):
        escrever_atomico(b"{}", destino)
    assert sorted(p.name for p in tmp_path.iterdir()) == ["ocupado.json"]


import zipfile  # noqa: E402

from tse_io import open_csv, parse_int, sha256_file, write_json_atomic  # noqa: E402


def test_open_csv_le_igual_solto_e_dentro_do_zip(tmp_path: Path) -> None:
    conteudo = '"CD_MUNICIPIO";"NM_MUNICIPIO"\r\n"93734";"GOIÂNIA"\r\n'.encode("latin-1")
    solto = tmp_path / "dados.csv"
    solto.write_bytes(conteudo)
    zipado = tmp_path / "dados.zip"
    with zipfile.ZipFile(zipado, "w") as arquivo:
        arquivo.writestr("dados.csv", conteudo)
        arquivo.writestr("leiame.txt", "não é csv")
    for caminho in (solto, zipado):
        with open_csv(caminho, "teste") as (membro, leitor):
            assert membro == "dados.csv"
            assert list(leitor) == [{"CD_MUNICIPIO": "93734", "NM_MUNICIPIO": "GOIÂNIA"}]


def test_parse_int_vazio_e_zero_texto_e_erro() -> None:
    assert parse_int("", "QT", 1) == 0
    assert parse_int(" 42 ", "QT", 1) == 42
    with pytest.raises(ValueError, match="linha 7"):
        parse_int("#NULO#", "QT", 7)


def test_write_json_atomic_compacto_e_indentado(tmp_path: Path) -> None:
    destino = tmp_path / "x.json"
    write_json_atomic({"a": [1, 2]}, destino)
    assert destino.read_text(encoding="utf-8") == '{"a":[1,2]}\n'
    write_json_atomic({"a": 1}, destino, indent=2)
    assert destino.read_text(encoding="utf-8") == '{\n  "a": 1\n}\n'
    assert len(sha256_file(destino)) == 64


def _pacote_de_perfil(tmp_path: Path, ano: int, com_coluna: str | None = None) -> Path:
    from zipfile import ZipFile

    import process_tse
    from estado import UF

    valores = {"DT_GERACAO": "01/01/2030", "SG_UF": UF, "CD_MUNICIPIO": "1",
               "NM_MUNICIPIO": "TESTE", "NR_ZONA": "1", "DS_GENERO": "FEMININO",
               "DS_FAIXA_ETARIA": "21 a 24 anos"}
    if com_coluna is not None:
        valores["ANO_ELEICAO"] = com_coluna
    colunas = sorted(process_tse.PROFILE_REQUIRED_COLUMNS | set(valores))
    linha = [valores.get(coluna, "1") for coluna in colunas]
    corpo = ";".join(f'"{c}"' for c in colunas) + "\r\n" + ";".join(f'"{v}"' for v in linha)
    caminho = tmp_path / f"perfil_eleitorado_{ano}.zip"
    with ZipFile(caminho, "w") as arquivo:
        arquivo.writestr(f"perfil_eleitorado_{ano}_{UF.lower()}.csv", corpo.encode("latin-1"))
    return caminho


def test_ano_do_eleitorado_sai_do_pacote_do_tse(tmp_path: Path) -> None:
    import process_tse

    ano, membro = process_tse.ano_do_pacote(_pacote_de_perfil(tmp_path, 2030))
    assert ano == 2030
    assert membro.startswith("perfil_eleitorado_2030_")


def test_ano_passado_que_nao_bate_com_o_pacote_recusa_rodar(tmp_path: Path) -> None:
    pacote = _pacote_de_perfil(tmp_path, 2030)
    correspondencia = tmp_path / "municipio_tse_ibge.zip"
    correspondencia.write_bytes(b"")
    resultado = subprocess.run(
        [sys.executable, "scripts/process_tse.py", "--profile-zip", str(pacote),
         "--mapping-zip", str(correspondencia), "--ano", "2026",
         "--output", str(tmp_path / "saida.json")],
        cwd=RAIZ, capture_output=True, text=True, check=False,
    )
    assert resultado.returncode != 0
    assert "--ano 2026 não bate com o pacote do TSE" in resultado.stderr
    assert not (tmp_path / "saida.json").exists()


def test_coluna_de_ano_diferente_do_nome_do_pacote_reprova(tmp_path: Path) -> None:
    import process_tse

    pacote = _pacote_de_perfil(tmp_path, 2030, com_coluna="2028")
    ano, membro = process_tse.ano_do_pacote(pacote)
    with pytest.raises(RuntimeError, match="ANO_ELEICAO"):
        process_tse.load_profile(pacote, membro, ano)
