"""Gera os arquivos de identidade da instalação a partir de campanha.conf.

Existe porque a identidade (estado + candidatura) precisa viver em várias
linguagens ao mesmo tempo — TypeScript no frontend, Python no ETL, Python de
novo no backend (que no Railway é container separado e não enxerga scripts/),
JSON no contrato do agente e HTML no título da página. Manter isso em
concordância à mão foi a origem de vários bugs silenciosos nesta base.

DUAS CORREÇÕES QUE ESTA VERSÃO CARREGA
--------------------------------------
1. O gerador anterior emitia um formato que o código NÃO importava
   (`primeiroNome`/`tratamento`/`cargoPretendido` contra os
   `nomeTratamento`/`rotuloAba` que os componentes de fato usam) e exigia
   chaves que o campanha.conf não tinha. Ou seja: não rodava, e se rodasse
   quebrava o build. Os templates abaixo emitem exatamente o que o código
   consome — o código é a verdade, o gerador serve a ele.

2. Ele cobria cinco arquivos. Sobravam dezenas com a marca da campanha
   anterior escrita à mão, incluindo o `index.html`, que é o TÍTULO DA ABA DO
   NAVEGADOR: a instalação nova abria com a marca da instalação velha. Agora
   os arquivos com marca visível também são gerados.

Uso (normalmente via `bash aplicar_campanha.sh` na raiz):

    python3 scripts/aplicar_campanha.py [--conferir]

--conferir não escreve: compara e sai 1 se divergir. Serve para o CI acusar
que alguém editou um arquivo gerado à mão.
"""

from __future__ import annotations

import argparse
import re
import shlex
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
CONF = RAIZ / "campanha.conf"

# Uma implementação só da resolução do template, importada — não copiada.
# Copiá-la aqui recriaria a divergência silenciosa que motivou
# scripts/gerar_agent_tools.py a existir como arquivo próprio.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from gerar_agent_tools import resolver as resolver_agent_tools  # noqa: E402

AVISO_TS = """/**
 * ARQUIVO GERADO por scripts/aplicar_campanha.sh a partir do campanha.conf.
 * NÃO EDITE À MÃO: a próxima aplicação sobrescreve. Para mudar qualquer
 * valor, edite o campanha.conf e rode o aplicador de novo.
 */
"""

AVISO_PY = '''"""ARQUIVO GERADO por scripts/aplicar_campanha.py a partir do campanha.conf.

NAO EDITE A MAO: a proxima aplicacao sobrescreve.
"""
'''

OBRIGATORIAS = [
    "ESTADO_UF", "ESTADO_NOME", "ESTADO_CODIGO_IBGE", "ESTADO_MUNICIPIOS",
    "ESTADO_CAPITAL_NOME", "ESTADO_CAPITAL_IBGE",
    "ESTADO_CENTRO_LAT", "ESTADO_CENTRO_LNG",
    "ESTADO_LIMITE_NORTE", "ESTADO_LIMITE_SUL",
    "ESTADO_LIMITE_OESTE", "ESTADO_LIMITE_LESTE",
    "ESTADO_CEP_PREFIXO", "ESTADO_CEP_FAIXAS",
    "CANDIDATA_NOME_COMPLETO", "CANDIDATA_NOME_TRATAMENTO", "CANDIDATA_MARCA",
    "CANDIDATA_ROTULO_ABA", "CANDIDATA_PARTIDO", "CANDIDATA_GENERO",
    "CANDIDATA_NOME_TSE", "CANDIDATA_PARTIDO_TSE", "CANDIDATA_ANOS",
    "CANDIDATA_SNAPSHOT", "CANDIDATA_FOTO",
]

#: Formatos de retrato que o bundler resolve como asset. A lista é fechada de
#: propósito: um .heic apontado no conf seria copiado sem erro e o navegador
#: não o mostraria — falha silenciosa, que é o gênero de bug que este
#: aplicador existe para impedir.
FOTO_EXTENSOES = {".jpg", ".jpeg", ".png", ".webp", ".avif"}

#: Onde a foto passa a morar DENTRO do repositório. O nome não leva o nome de
#: ninguém: é a mesma chave em toda instalação, então o import gerado não muda
#: quando a candidatura muda — e um arquivo esquecido aqui é sobrescrito pela
#: aplicação seguinte, em vez de conviver com o novo.
FOTO_DESTINO = RAIZ / "src/assets/candidata-foto"

#: Flexões por gênero. Uma tabela, não ternários espalhados: quando a
#: instalação troca de F para M, tudo vira junto ou nada vira.
FLEXOES = {
    "F": {
        "ela": "ela", "dela": "dela", "nela": "nela",
        "na": "na", "pela": "pela", "aCandidata": "a candidata",
    },
    "M": {
        "ela": "ele", "dela": "dele", "nela": "nele",
        "na": "no", "pela": "pelo", "aCandidata": "o candidato",
    },
}

#: Variantes de marca de TODAS as instalações conhecidas, mapeadas para a
#: chave do conf que carrega o valor NOVO correspondente. O mapeamento é por
#: variante — nome completo vira nome completo, tratamento vira tratamento,
#: marca vira marca — porque uma substituição achatada ("qualquer variante ->
#: MARCA") é com perda: "Dra. Adriana Accorsi" virava "Dra. EDWARD" na ida e
#: "Dra. ACCORSI" na volta, degradando o texto a cada troca de instalação.
#: Ordem importa: variantes mais longas primeiro, para o nome completo não
#: ser parcialmente consumido pelo tratamento ou pela marca.
#: Acrescente as variantes ao criar uma instalação nova, senão a seguinte
#: herda a marca desta.
MARCAS_CONHECIDAS: list[tuple[str, str]] = [
    (r"\bDra\. Adriana Accorsi\b", "CANDIDATA_NOME_COMPLETO"),
    (r"\bAdriana Accorsi\b", "CANDIDATA_NOME_COMPLETO"),
    (r"\bDra\. Adriana\b", "CANDIDATA_NOME_TRATAMENTO"),
    (r"\bACCORSI\b", "CANDIDATA_MARCA"),
    (r"\bProfessor Edward Madureira\b", "CANDIDATA_NOME_COMPLETO"),
    (r"\bEdward Madureira\b", "CANDIDATA_NOME_COMPLETO"),
    (r"\bProfessor Edward\b", "CANDIDATA_NOME_TRATAMENTO"),
    (r"\bEDWARD\b", "CANDIDATA_MARCA"),
    (r"\bPaulo Pimenta\b", "CANDIDATA_NOME_COMPLETO"),
    (r"\bPIMENTA\b", "CANDIDATA_MARCA"),
]


def carregar_conf() -> dict[str, str]:
    """Lê campanha.conf como KEY=valor, respeitando aspas de shell."""
    if not CONF.is_file():
        sys.exit(f"ERRO: {CONF} não encontrado.")

    conf: dict[str, str] = {}
    for numero, linha in enumerate(CONF.read_text(encoding="utf-8").splitlines(), 1):
        crua = linha.strip()
        if not crua or crua.startswith("#"):
            continue
        if "=" not in crua:
            sys.exit(f"ERRO: campanha.conf linha {numero}: esperava KEY=valor.")
        chave, valor = crua.split("=", 1)
        try:
            partes = shlex.split(valor, comments=True)
        except ValueError as erro:
            sys.exit(f"ERRO: campanha.conf linha {numero}: {erro}")
        conf[chave.strip()] = partes[0] if partes else ""

    faltando = [c for c in OBRIGATORIAS if c not in conf]
    if faltando:
        sys.exit("ERRO: faltam chaves em campanha.conf: " + ", ".join(faltando))

    validar(conf)
    return conf


def validar(conf: dict[str, str]) -> None:
    """Recusa valores que gerariam bug silencioso lá na frente.

    Cada regra corresponde a um bug que já aconteceu neste projeto: contagem
    de municípios de outro estado reprovando base correta, código IBGE de
    outra capital deixando a seção de bairros vazia, validador de CEP
    recusando todo CEP do estado certo. Nenhum deles dava erro de build.
    """
    erros: list[str] = []

    if not re.fullmatch(r"[A-Z]{2}", conf["ESTADO_UF"]):
        erros.append("ESTADO_UF precisa ser a sigla de 2 letras maiúsculas (ex.: GO).")

    if not re.fullmatch(r"\d{2}", conf["ESTADO_CODIGO_IBGE"]):
        erros.append("ESTADO_CODIGO_IBGE precisa ter 2 dígitos (ex.: 52 para GO).")

    if not conf["ESTADO_MUNICIPIOS"].isdigit() or int(conf["ESTADO_MUNICIPIOS"]) <= 0:
        erros.append("ESTADO_MUNICIPIOS precisa ser um inteiro positivo.")

    capital = conf["ESTADO_CAPITAL_IBGE"]
    if not re.fullmatch(r"\d{7}", capital):
        erros.append("ESTADO_CAPITAL_IBGE precisa ter 7 dígitos (código municipal).")
    elif not capital.startswith(conf["ESTADO_CODIGO_IBGE"]):
        erros.append(
            f"ESTADO_CAPITAL_IBGE ({capital}) não começa com o código do estado "
            f"({conf['ESTADO_CODIGO_IBGE']}) — é a capital de outro estado. "
            "Isso deixaria a seção de bairros vazia, sem erro na tela."
        )

    if conf["CANDIDATA_GENERO"] not in FLEXOES:
        erros.append('CANDIDATA_GENERO precisa ser "F" ou "M".')

    if not re.fullmatch(r"\d", conf["ESTADO_CEP_PREFIXO"]):
        erros.append("ESTADO_CEP_PREFIXO precisa ser um único dígito.")

    # As FAIXAS não são deriváveis do prefixo: GO, DF e TO dividem o mesmo
    # dígito 7. O backend valida CEP de cadastro contra estas faixas — faixa
    # de outro estado recusa TODO endereço válido, silenciosamente.
    for faixa in conf["ESTADO_CEP_FAIXAS"].split():
        m = re.fullmatch(r"(\d{8})-(\d{8})", faixa)
        if not m:
            erros.append(
                f"ESTADO_CEP_FAIXAS: '{faixa}' inválida — use INICIO-FIM com "
                "8 dígitos cada (ex.: 72800000-72999999), separadas por espaço."
            )
            continue
        inicio, fim = int(m.group(1)), int(m.group(2))
        if inicio >= fim:
            erros.append(f"ESTADO_CEP_FAIXAS: '{faixa}' com início >= fim.")
        if m.group(1)[0] != conf["ESTADO_CEP_PREFIXO"]:
            erros.append(
                f"ESTADO_CEP_FAIXAS: '{faixa}' não começa com o "
                f"ESTADO_CEP_PREFIXO ({conf['ESTADO_CEP_PREFIXO']})."
            )

    for chave in ("ESTADO_CENTRO_LAT", "ESTADO_CENTRO_LNG", "ESTADO_LIMITE_NORTE",
                  "ESTADO_LIMITE_SUL", "ESTADO_LIMITE_OESTE", "ESTADO_LIMITE_LESTE"):
        try:
            float(conf[chave])
        except ValueError:
            erros.append(f"{chave} precisa ser um número (ex.: -15.93).")

    if not erros:
        if float(conf["ESTADO_LIMITE_SUL"]) >= float(conf["ESTADO_LIMITE_NORTE"]):
            erros.append("ESTADO_LIMITE_SUL precisa ser MENOR que ESTADO_LIMITE_NORTE.")
        if float(conf["ESTADO_LIMITE_OESTE"]) >= float(conf["ESTADO_LIMITE_LESTE"]):
            erros.append("ESTADO_LIMITE_OESTE precisa ser MENOR que ESTADO_LIMITE_LESTE.")

    # O snapshot da candidatura é import estático do bundler: caminho errado
    # não dá erro de runtime, dá aba de trajetória vazia.
    if not conf["CANDIDATA_SNAPSHOT"].startswith("src/data/candidato/"):
        erros.append("CANDIDATA_SNAPSHOT precisa estar em src/data/candidato/.")

    if not re.fullmatch(r"[\d ]+", conf["CANDIDATA_ANOS"].strip()):
        erros.append("CANDIDATA_ANOS: anos separados por espaço (ex.: 2018 2022).")

    # A foto é opcional (vazio = iniciais em círculo), mas quando preenchida
    # precisa ser um formato que o navegador mostre: extensão desconhecida
    # seria copiada sem reclamação e daria um retrato em branco na tela.
    foto = conf["CANDIDATA_FOTO"].strip()
    if foto and Path(foto).suffix.lower() not in FOTO_EXTENSOES:
        erros.append(
            f"CANDIDATA_FOTO: extensão '{Path(foto).suffix}' não é imagem que o "
            "navegador exiba — use " + ", ".join(sorted(FOTO_EXTENSOES)) + "."
        )

    if erros:
        sys.exit("ERRO em campanha.conf:\n  - " + "\n  - ".join(erros))


def ts(valor: str) -> str:
    return '"' + valor.replace("\\", "\\\\").replace('"', '\\"') + '"'


py = ts  # o mesmo escape serve para as duas linguagens


# ---------------------------------------------------------------- templates --

def gerar_estado_ts(c: dict[str, str]) -> str:
    return f"""{AVISO_TS}
/**
 * Fonte única da verdade sobre "que estado é este".
 */
export const ESTADO = {{
  /** Sigla usada pelo TSE e pelo IBGE nas URLs e nos arquivos de dados. */
  uf: {ts(c["ESTADO_UF"])},
  nome: {ts(c["ESTADO_NOME"])},
  /** Código numérico do IBGE. Todo código municipal do estado começa com ele. */
  codigoIbge: {ts(c["ESTADO_CODIGO_IBGE"])},
  municipios: {int(c["ESTADO_MUNICIPIOS"])},
  /** Centro aproximado para o enquadramento inicial do mapa. */
  centro: {{ lat: {float(c["ESTADO_CENTRO_LAT"])}, lng: {float(c["ESTADO_CENTRO_LNG"])} }},
  /** Retângulo que contém o estado, com folga; restringe a navegação do mapa. */
  limites: {{
    north: {float(c["ESTADO_LIMITE_NORTE"])},
    south: {float(c["ESTADO_LIMITE_SUL"])},
    west: {float(c["ESTADO_LIMITE_OESTE"])},
    east: {float(c["ESTADO_LIMITE_LESTE"])},
  }},
  /** Capital: usada como exemplo em textos de interface e sugestões do agente. */
  capital: {{ nome: {ts(c["ESTADO_CAPITAL_NOME"])}, codigoIbge: {ts(c["ESTADO_CAPITAL_IBGE"])} }},
  /** Primeiro dígito do CEP do estado; valida endereços na tela de cadastros. */
  cepPrefixo: {ts(c["ESTADO_CEP_PREFIXO"])},
}} as const;

const parametrosMalha = new URLSearchParams({{
  formato: "application/vnd.geo+json",
  qualidade: "minima",
  intrarregiao: "municipio",
}});

/** Malha municipal oficial, buscada em runtime (não versionamos o GeoJSON). */
export const URL_MALHA_MUNICIPAL =
  `https://servicodados.ibge.gov.br/api/v3/malhas/estados/${{ESTADO.uf}}?${{parametrosMalha.toString()}}`;

export const URL_MUNICIPIOS =
  `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${{ESTADO.uf}}/municipios`;
"""


def gerar_estado_backend(c: dict[str, str]) -> str:
    r"""Backend consome um conjunto DIFERENTE do dos scripts.

    Este template existe separado porque foi exatamente aqui que nasceu um
    bug: o gerador emitia só CEP_PREFIXO e o app/schemas.py lê CEP_FAIXAS —
    AttributeError em runtime na validação de cadastro, invisível para o
    tsc. O template agora espelha o que `grep "estado\."` encontra no app.
    """
    faixas = ",\n    ".join(
        f"({int(a):_}, {int(b):_})"
        for a, b in (f.split("-") for f in c["ESTADO_CEP_FAIXAS"].split())
    )
    return f'''{AVISO_PY}
# Espelha src/config/estado.ts para o backend (container separado, sem src/).

from __future__ import annotations

from typing import Final

UF: Final[str] = {py(c["ESTADO_UF"])}
NOME: Final[str] = {py(c["ESTADO_NOME"])}
MUNICIPIOS: Final[int] = {int(c["ESTADO_MUNICIPIOS"])}
CAPITAL_NOME: Final[str] = {py(c["ESTADO_CAPITAL_NOME"])}

# Faixas de CEP do estado (validação de endereço nos cadastros). NÃO são
# deriváveis do prefixo: GO, DF e TO dividem o dígito 7.
CEP_FAIXAS: Final[tuple[tuple[int, int], ...]] = (
    {faixas},
)

# Retângulo do estado — sanidade de coordenadas em geocodificação.
LATITUDE_MIN: Final[float] = {float(c["ESTADO_LIMITE_SUL"])}
LATITUDE_MAX: Final[float] = {float(c["ESTADO_LIMITE_NORTE"])}
LONGITUDE_MIN: Final[float] = {float(c["ESTADO_LIMITE_OESTE"])}
LONGITUDE_MAX: Final[float] = {float(c["ESTADO_LIMITE_LESTE"])}
'''


def gerar_estado_py(c: dict[str, str], nota: str) -> str:
    return f'''{AVISO_PY}
{nota}

from __future__ import annotations

from typing import Final

UF: Final[str] = {py(c["ESTADO_UF"])}
NOME: Final[str] = {py(c["ESTADO_NOME"])}
CODIGO_IBGE: Final[str] = {py(c["ESTADO_CODIGO_IBGE"])}
MUNICIPIOS: Final[int] = {int(c["ESTADO_MUNICIPIOS"])}
CAPITAL_NOME: Final[str] = {py(c["ESTADO_CAPITAL_NOME"])}
CAPITAL_IBGE: Final[str] = {py(c["ESTADO_CAPITAL_IBGE"])}
CEP_PREFIXO: Final[str] = {py(c["ESTADO_CEP_PREFIXO"])}
LIMITE_NORTE: Final[float] = {float(c["ESTADO_LIMITE_NORTE"])}
LIMITE_SUL: Final[float] = {float(c["ESTADO_LIMITE_SUL"])}
LIMITE_OESTE: Final[float] = {float(c["ESTADO_LIMITE_OESTE"])}
LIMITE_LESTE: Final[float] = {float(c["ESTADO_LIMITE_LESTE"])}
'''


def gerar_candidata_ts(c: dict[str, str]) -> str:
    f = FLEXOES[c["CANDIDATA_GENERO"]]
    return f"""{AVISO_TS}
/**
 * Identidade da candidatura atendida por esta instalação — fonte única da
 * verdade sobre "quem é a candidatura", no mesmo papel que
 * `config/estado.ts` cumpre para "que estado é este".
 */

export const CANDIDATA = {{
  /** Nome como aparece em texto corrido e em cabeçalho de janela. */
  nomeCompleto: {ts(c["CANDIDATA_NOME_COMPLETO"])},
  /** Forma de tratamento curta para frases de interface. */
  nomeTratamento: {ts(c["CANDIDATA_NOME_TRATAMENTO"])},
  /** Marca em caixa alta: aba do navegador, tela de carregamento, cabeçalho. */
  nomeAba: {ts(c["CANDIDATA_MARCA"])},
  /** Rótulo curto da aba do painel do mapa. */
  rotuloAba: {ts(c["CANDIDATA_ROTULO_ABA"])},
  partido: {ts(c["CANDIDATA_PARTIDO"])},
  /** "F" | "M": flexiona rótulos de cargo e de resultado. O tipo fica
   * alargado de propósito: com `as const` puro, o literal ("F" OU "M")
   * transformava a comparação com o outro valor em erro de compilação —
   * um bug que só aparecia na primeira instalação masculina. */
  genero: {ts(c["CANDIDATA_GENERO"])} as "F" | "M",
}} as const;

/**
 * Flexões prontas para prosa de interface. Geradas aqui — em vez de ternário
 * por componente — para a flexão morar num lugar só e ser a mesma do
 * contrato do agente, que sai deste mesmo conf.
 */
export const FLEXAO = {{
  ela: {ts(f["ela"])},
  dela: {ts(f["dela"])},
  nela: {ts(f["nela"])},
  /** "na"/"no": "quem vota <na> <tratamento>". */
  na: {ts(f["na"])},
  /** "pela"/"pelo": "disputada <pela> candidatura". */
  pela: {ts(f["pela"])},
  aCandidata: {ts(f["aCandidata"])},
}} as const;
"""


def foto_origem(c: dict[str, str]) -> Path | None:
    """Arquivo de foto apontado pelo conf, resolvido. None quando vazio.

    Absoluto vale como está; relativo é contado da raiz do projeto. Quem
    aplica normalmente tem a foto fora do repositório — é justamente por isso
    que ela é COPIADA para dentro em vez de referenciada de onde está.
    """
    bruto = c["CANDIDATA_FOTO"].strip()
    if not bruto:
        return None
    caminho = Path(bruto)
    return caminho if caminho.is_absolute() else RAIZ / caminho


def foto_destino(c: dict[str, str]) -> Path | None:
    """Onde a foto passa a viver dentro de src/assets/. None quando não há."""
    origem = foto_origem(c)
    return None if origem is None else FOTO_DESTINO.with_suffix(origem.suffix.lower())


def gerar_foto_ts(c: dict[str, str]) -> str:
    """Módulo com a referência da foto — ou com o `null` que aciona o retrocesso.

    O import é do arquivo COPIADO em src/assets/, nunca do caminho do conf: o
    conf descreve o disco de quem aplicou, e a imagem do Docker não tem esse
    disco. Aqui o bundler resolve um asset versionado, e o resultado é o mesmo
    em qualquer máquina.

    Este módulo fica FORA da fachada `config/campanha.ts` de propósito. A
    fachada é importada por testes que rodam no node puro
    (`node --experimental-strip-types`), e o node não sabe importar um .jpeg:
    pendurar a foto nela derrubaria a suíte inteira de identidade. Quem
    precisa do retrato importa daqui; quem precisa de nome, gênero e flexão
    continua importando da fachada.
    """
    destino = foto_destino(c)
    if destino is None:
        corpo = """
/**
 * Esta instalação não tem foto de candidatura: `CANDIDATA_FOTO` está vazio no
 * campanha.conf. A aba da candidatura mostra as iniciais do nome em círculo.
 */

export const FOTO_DA_CANDIDATURA: string | null = null;
"""
    else:
        relativo = f"../assets/{destino.name}"
        corpo = f"""
/**
 * Retrato da candidatura desta instalação, copiado para src/assets/ pelo
 * aplicador a partir de `CANDIDATA_FOTO` no campanha.conf.
 *
 * O caminho é sempre interno ao repositório: o build roda em container que
 * não enxerga o disco de quem aplicou.
 */

import foto from {ts(relativo)};

export const FOTO_DA_CANDIDATURA: string | null = foto;
"""
    return f"{AVISO_TS}{corpo}"


def gerar_candidata_py(c: dict[str, str]) -> str:
    f = FLEXOES[c["CANDIDATA_GENERO"]]
    return f'''{AVISO_PY}
# Espelha src/config/candidata.ts para o runtime Python — a API e o prompt do
# agente leem daqui, porque no deploy o backend sobe sem acesso a src/.

from __future__ import annotations

from typing import Final

NOME_COMPLETO: Final[str] = {py(c["CANDIDATA_NOME_COMPLETO"])}
NOME_TRATAMENTO: Final[str] = {py(c["CANDIDATA_NOME_TRATAMENTO"])}
MARCA: Final[str] = {py(c["CANDIDATA_MARCA"])}
PARTIDO: Final[str] = {py(c["CANDIDATA_PARTIDO"])}
GENERO: Final[str] = {py(c["CANDIDATA_GENERO"])}

# Flexoes de genero para prosa gerada no backend (prompt do agente).
ELA: Final[str] = {py(f["ela"])}
DELA: Final[str] = {py(f["dela"])}
NELA: Final[str] = {py(f["nela"])}
'''


def _trocar_marca(texto: str, c: dict[str, str]) -> str:
    """Substituição em PASSADA ÚNICA, nunca em cascata.

    Aplicar os padrões em sequência reintroduzia o bug de acumulação: o
    padrão "Edward Madureira" casava DENTRO do "Professor Edward Madureira"
    que o padrão anterior tinha acabado de escrever, e cada aplicação do
    gerador acrescentava um "Professor " ao texto. Com o regex combinado,
    cada trecho do texto é visitado uma vez só; a alternativa vencedora é a
    primeira da lista (mais longa primeiro), e o resultado nunca volta a ser
    examinado. Aplicar duas vezes produz o mesmo texto — propriedade que o
    --conferir exige.
    """
    combinado = re.compile("|".join(f"(?:{padrao})" for padrao, _ in MARCAS_CONHECIDAS))

    def substituir(m: re.Match[str]) -> str:
        trecho = m.group(0)
        for padrao, chave in MARCAS_CONHECIDAS:
            if re.fullmatch(padrao, trecho):
                return c[chave]
        return trecho  # inalcançável: o combinado só casa o que a lista casa

    return combinado.sub(substituir, texto)


def gerar_index_html(c: dict[str, str], atual: str) -> str:
    """Reescreve APENAS <title> e a meta description.

    Regenerar o HTML inteiro exigiria o gerador conhecer a árvore de scripts
    do Vite — acoplamento errado. Substituição cirúrgica: o resto do arquivo
    segue editável à mão, como deve ser.
    """
    marca = c["CANDIDATA_MARCA"]
    descricao = (
        f"{marca} — mapa de inteligência territorial do eleitorado "
        f"de {c['ESTADO_NOME']}."
    )
    saida = re.sub(
        r"<title>.*?</title>",
        f"<title>{marca} · Inteligência territorial</title>",
        atual,
        flags=re.DOTALL,
    )
    return re.sub(
        r'(<meta\s+name="description"\s+content=\s*)"[^"]*"',
        lambda m: f'{m.group(1)}"{descricao}"',
        saida,
        flags=re.DOTALL,
    )


def gerar_caddyfile(c: dict[str, str], atual: str) -> str:
    """Só o comentário-cabeçalho, que é onde a marca aparece."""
    return _trocar_marca(atual, c)


TEMPLATE_AGENTE = RAIZ / "shared/agent-tools.template.json"


def gerar_agent_tools(c: dict[str, str]) -> str:
    """Contrato do agente RESOLVIDO A PARTIR DO TEMPLATE.

    ANTES ESTA FUNÇÃO ERA O BURACO DO VERIFICADOR. Ela recebia o arquivo
    concreto que já estava em disco e só trocava as variantes de marca nele.
    Consequência: tudo que o template ganhasse depois (ferramenta nova,
    correção de texto) nunca chegava ao arquivo, e tudo que apodrecesse nele
    — "Goiás" no estado, "Goiânia" na capital, "dela" numa instalação
    masculina — permanecia, porque nenhuma dessas coisas é variante de marca.
    O `--conferir` comparava o arquivo podre com ele mesmo passado pelo
    troca-marca e anunciava "OK: tudo em dia".

    Agora o esperado vem do template, pela MESMA função que os outros dois
    caminhos de geração usam (`scripts/gerar_agent_tools.py`). Divergência
    entre template resolvido e arquivo concreto passa a ser exatamente o que
    o `--conferir` enxerga.
    """
    f = FLEXOES[c["CANDIDATA_GENERO"]]
    if not TEMPLATE_AGENTE.is_file():
        sys.exit(
            f"ERRO: {TEMPLATE_AGENTE.relative_to(RAIZ)} não encontrado — sem ele "
            "não há como gerar nem conferir o contrato do agente."
        )
    return resolver_agent_tools(
        TEMPLATE_AGENTE.read_text(encoding="utf-8"),
        nome=c["CANDIDATA_NOME_COMPLETO"],
        ela=f["ela"],
        dela=f["dela"],
        nela=f["nela"],
        estado_nome=c["ESTADO_NOME"],
        capital=c["ESTADO_CAPITAL_NOME"],
    )


# ------------------------------------------------------------------- escrita --

def alvos(c: dict[str, str]) -> list[tuple[Path, str]]:
    """(caminho, conteúdo) de tudo que este script controla."""
    lista: list[tuple[Path, str]] = [
        (RAIZ / "src/config/estado.ts", gerar_estado_ts(c)),
        (
            RAIZ / "scripts/estado.py",
            gerar_estado_py(c, "# Espelha src/config/estado.ts para os scripts de ETL."),
        ),
        (RAIZ / "backend/app/estado.py", gerar_estado_backend(c)),
        (RAIZ / "src/config/candidata.ts", gerar_candidata_ts(c)),
        (RAIZ / "backend/app/candidata.py", gerar_candidata_py(c)),
        (RAIZ / "src/config/fotoDaCandidatura.ts", gerar_foto_ts(c)),
    ]

    # Arquivos com marca VISÍVEL que antes ficavam escritos à mão — é onde a
    # instalação nova herdava o nome da anterior.
    for caminho, funcao in (
        (RAIZ / "index.html", gerar_index_html),
        (RAIZ / "Caddyfile", gerar_caddyfile),
        (RAIZ / "Caddyfile.railway", gerar_caddyfile),
    ):
        if caminho.is_file():
            lista.append((caminho, funcao(c, caminho.read_text(encoding="utf-8"))))

    # Contrato do agente: vem do TEMPLATE, não do arquivo em disco. As duas
    # cópias concretas recebem o MESMO texto — backend/data/ é espelho de
    # shared/ (backend/tests/test_agent.py cobra isso) porque no Railway o
    # serviço `api` sobe com Root Directory backend/ e não enxerga shared/.
    if TEMPLATE_AGENTE.is_file():
        contrato = gerar_agent_tools(c)
        lista.append((RAIZ / "shared/agent-tools.json", contrato))
        lista.append((RAIZ / "backend/data/agent-tools.json", contrato))
        # O template também é espelhado, pelo mesmo motivo. Sem isto, os dois
        # templates podiam divergir e o caminho "backend sozinho" passaria a
        # gerar um contrato diferente do da raiz, de novo em silêncio.
        lista.append(
            (
                RAIZ / "backend/data/agent-tools.template.json",
                TEMPLATE_AGENTE.read_text(encoding="utf-8"),
            )
        )

    return lista


def alvos_binarios(conf: dict[str, str]) -> list[tuple[Path, bytes]]:
    """A foto da candidatura, copiada para dentro do repositório.

    Vive fora de `alvos()` porque `alvos()` compara e escreve TEXTO, e uma
    imagem passada por `read_text` estoura em UnicodeDecodeError. O contrato é
    o mesmo — (caminho, conteúdo esperado) —, só que em bytes.

    Fonte ausente NÃO é erro quando a cópia já está versionada: quem clona o
    repositório em outra máquina, e o CI que roda `--conferir`, não têm o
    disco de quem aplicou. O que seria erro é o conf prometer um retrato que
    não existe em lugar nenhum — aí a tela cairia para as iniciais sem que
    ninguém tivesse pedido isso.
    """
    destino = foto_destino(conf)
    if destino is None:
        return []

    origem = foto_origem(conf)
    assert origem is not None  # destino só é None quando a origem também é

    if origem.is_file():
        return [(destino, origem.read_bytes())]

    if destino.is_file():
        print(
            f"  aviso: {origem} não existe nesta máquina; mantendo "
            f"{destino.relative_to(RAIZ)} como está.",
            file=sys.stderr,
        )
        return [(destino, destino.read_bytes())]

    sys.exit(
        f"ERRO: CANDIDATA_FOTO aponta para {origem}, que não existe, e não há "
        f"cópia em {destino.relative_to(RAIZ)}. Corrija o caminho no "
        "campanha.conf ou deixe o campo vazio para usar as iniciais."
    )


def fotos_obsoletas(conf: dict[str, str]) -> list[Path]:
    """Retratos de instalações anteriores que sobraram em src/assets/.

    O rosto errado é o pior defeito possível neste projeto, e um arquivo
    órfão é como ele volta: trocar de .jpeg para .png deixaria o retrato
    antigo no repositório, pronto para ser referenciado de novo por engano na
    aplicação seguinte. A varredura é do PADRÃO de nome, então nunca alcança
    outro asset.
    """
    destino = foto_destino(conf)
    return [
        caminho
        for caminho in sorted(FOTO_DESTINO.parent.glob(f"{FOTO_DESTINO.name}.*"))
        if caminho != destino
    ]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--conferir", action="store_true")
    args = parser.parse_args()

    conf = carregar_conf()
    divergentes: list[Path] = []

    # A foto é resolvida ANTES de qualquer escrita. `alvos_binarios` aborta
    # quando o conf promete um retrato que não existe em lugar nenhum, e
    # abortar no meio deixaria `fotoDaCandidatura.ts` já gravado importando um
    # asset que não foi copiado — repositório que não compila, por causa de um
    # caminho errado no conf. Resolver primeiro faz o erro sair antes de o
    # primeiro arquivo ser tocado.
    binarios = alvos_binarios(conf)

    for caminho, conteudo in alvos(conf):
        atual = caminho.read_text(encoding="utf-8") if caminho.is_file() else None
        if atual == conteudo:
            continue
        if args.conferir:
            divergentes.append(caminho)
            continue
        caminho.parent.mkdir(parents=True, exist_ok=True)
        caminho.write_text(conteudo, encoding="utf-8")
        print(f"  escrito {caminho.relative_to(RAIZ)}")

    for caminho, bytes_esperados in binarios:
        atual = caminho.read_bytes() if caminho.is_file() else None
        if atual == bytes_esperados:
            continue
        if args.conferir:
            divergentes.append(caminho)
            continue
        caminho.parent.mkdir(parents=True, exist_ok=True)
        caminho.write_bytes(bytes_esperados)
        print(f"  copiado {caminho.relative_to(RAIZ)}")

    for caminho in fotos_obsoletas(conf):
        if args.conferir:
            divergentes.append(caminho)
            continue
        caminho.unlink()
        print(f"  removido {caminho.relative_to(RAIZ)} (retrato de outra instalação)")

    if args.conferir and divergentes:
        print("Arquivos gerados divergem de campanha.conf:", file=sys.stderr)
        for caminho in divergentes:
            print(f"  - {caminho.relative_to(RAIZ)}", file=sys.stderr)
        print("Rode: bash aplicar_campanha.sh", file=sys.stderr)
        return 1

    print("OK: tudo em dia." if args.conferir else "OK: identidade aplicada.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
