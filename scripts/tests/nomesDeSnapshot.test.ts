import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { ESTADO } from "../../src/config/estado.ts";

/**
 * Nome de snapshot não carrega a sigla do estado.
 *
 * Os arquivos se chamavam `electorate-go.json`, `socioeconomic-go.json` e
 * assim por diante — com o `-go` escrito como literal nos defaults do ETL,
 * não derivado de `estado.UF`. Numa instalação de outro estado o ETL
 * continuaria gravando `-go`, e os imports estáticos do frontend
 * (`import x from "../data/electorate-go.json"`) não têm como ser
 * parametrizados em build. Resultado: a troca de estado exigia um grep por
 * "go" — que é exatamente o tipo de tarefa manual que o coringa existe para
 * eliminar.
 *
 * A regra agora é a mesma do snapshot da candidatura: NOME FIXO, conteúdo
 * variável. `electorate.json` é o eleitorado deste estado, seja ele qual for.
 *
 * O teste varre `gerar_dados.sh` junto quando ele existe. Ele é quem chama os
 * ETLs com `--out`, e uma sobra ali reintroduz o sufixo pelo caminho de trás:
 * o código leria `electorate.json` enquanto o gerador escreveria
 * `electorate-go.json`, e a tela mostraria "dados ainda não gerados" sem
 * ninguém entender por quê.
 */

function raiz(relativo: string): string {
  return fileURLToPath(new URL(`../../${relativo}`, import.meta.url));
}

function existe(relativo: string): boolean {
  try {
    statSync(raiz(relativo));
    return true;
  } catch {
    return false;
  }
}

function fontes(): string[] {
  const resultado: string[] = [];
  const visitar = (dir: string) => {
    for (const nome of readdirSync(raiz(dir))) {
      const relativo = `${dir}/${nome}`;
      if (relativo === "src/data" || nome === "node_modules" || nome === "__pycache__" || relativo === "backend/data") continue;
      if (statSync(raiz(relativo)).isDirectory()) visitar(relativo);
      else if (/\.(ts|tsx|py|sh)$/.test(nome)) resultado.push(relativo);
    }
  };
  visitar("src");
  visitar("scripts");
  visitar("backend");
  if (existe("gerar_dados.sh")) resultado.push("gerar_dados.sh");
  return resultado;
}

test("nenhum caminho de snapshot carrega sigla de estado — de QUALQUER estado", () => {
  // Não só a UF configurada: um `-rs.json` sobrando de outra instalação é o
  // mesmo defeito. A sobra do RS não era hipótese aqui — o serviço de CEP
  // desta base validava faixas do Rio Grande do Sul com mensagem falando de
  // Goiás.
  const sufixo = /[A-Za-z0-9_]+-(a[clpm]|ba|ce|df|es|go|ma|m[gst]|p[abeir]|r[jnors]|s[cep]|to)\.json/g;
  for (const arquivo of fontes()) {
    // O próprio arquivo cita os nomes antigos no comentário que explica a
    // regra. Excluir é preferível a apagar a explicação.
    // Dois arquivos citam os nomes antigos ao DOCUMENTAR o defeito: este e o
    // estado.test.ts, que registra os cinco resquícios do RS. Apagar a
    // história para passar no teste seria perder o porquê da regra.
    if (
      arquivo.endsWith("nomesDeSnapshot.test.ts") ||
      arquivo.endsWith("estado.test.ts")
    )
      continue;
    const achados = readFileSync(raiz(arquivo), "utf-8").match(sufixo);
    assert.equal(
      achados,
      null,
      `${arquivo} referencia ${achados?.[0]} — snapshots têm nome fixo; ` +
        "a sigla do estado vive em config/estado.ts, não no nome do arquivo.",
    );
  }
});

test("os snapshots no disco também estão sem sufixo", () => {
  // Renomear no código sem renomear no disco produz exatamente o mesmo
  // sintoma que o teste acima previne, só que do outro lado.
  //
  // Árvore recém-montada não tem src/data — os snapshots ainda não foram
  // gerados nem copiados. Isso não é sufixo errado, é ausência: nada a
  // conferir, e o teste diz isso em vez de estourar no readdir.
  if (!existe("src/data")) return;
  const sufixo = new RegExp(`-${ESTADO.uf.toLowerCase()}\\.json$`);
  for (const nome of readdirSync(raiz("src/data"))) {
    assert.ok(
      !sufixo.test(nome),
      `src/data/${nome} ainda tem o sufixo do estado no nome.`,
    );
  }
});
