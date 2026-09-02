import type { Rodada, ResultadoDaTarefa } from "./tipos.ts";

/**
 * Relatório legível de uma rodada.
 *
 * O que ele mostra e por quê: acerto geral serve para comparar rodadas, mas
 * sozinho não diz onde mexer. Acerto POR CATEGORIA diz — uma queda concentrada
 * em "armadilha" é problema de prompt ou de aviso de ferramenta, e uma queda em
 * "cruzamento" é problema de encadeamento. O uso de ferramentas fecha o
 * diagnóstico: ferramenta que ninguém chama é ferramenta mal descrita, e
 * ferramenta chamada em toda tarefa costuma estar fazendo trabalho que deveria
 * ser de outra.
 */

function pct(parte: number, total: number): string {
  return total === 0 ? "—" : `${((100 * parte) / total).toFixed(0)}%`;
}

function barra(parte: number, total: number, largura = 18): string {
  if (total === 0) return " ".repeat(largura);
  const cheias = Math.round((largura * parte) / total);
  return "█".repeat(cheias) + "·".repeat(largura - cheias);
}

function agrupar(resultados: ResultadoDaTarefa[]): Map<string, ResultadoDaTarefa[]> {
  const mapa = new Map<string, ResultadoDaTarefa[]>();
  for (const r of resultados) {
    const lista = mapa.get(r.categoria) ?? [];
    lista.push(r);
    mapa.set(r.categoria, lista);
  }
  return mapa;
}

export function renderizarRelatorio(rodada: Rodada): string {
  const L: string[] = [];
  const r = rodada.resultados;
  const acertos = r.filter((x) => x.acertou).length;
  const tokens = r.reduce((s, x) => s + x.tokensEntrada + x.tokensSaida, 0);
  const entrada = r.reduce((s, x) => s + x.tokensEntrada, 0);
  const saida = r.reduce((s, x) => s + x.tokensSaida, 0);
  const chamadas = r.reduce((s, x) => s + x.chamadas, 0);
  const falhas = r.filter((x) => x.falhaDeExecucao !== null);

  const cacheados = r.reduce((s, x) => s + x.tokensCacheados, 0);
  const truncadasTotal = r.filter((x) => x.truncou).length;
  /*
    Custo calculado com o preço do dia, gravado na rodada. Os tokens cacheados
    são uma FATIA de `entrada`, não uma parcela à parte — cobrá-los duas vezes
    inflaria o custo de quem mais economizou, que é o contrário do que este
    relatório existe para mostrar.
  */
  const naoCacheados = Math.max(0, entrada - cacheados);
  const custo =
    (naoCacheados * rodada.preco.entrada) / 1e6 +
    (cacheados * rodada.preco.cacheLeitura) / 1e6 +
    (saida * rodada.preco.saida) / 1e6;
  const custoSemCache = (entrada * rodada.preco.entrada) / 1e6 + (saida * rodada.preco.saida) / 1e6;

  L.push("=".repeat(72));
  L.push(`AVALIAÇÃO DO AGENTE — ${rodada.quando}`);
  L.push(`modelo ${rodada.modelo} · juiz ${rodada.juiz} · cache ${rodada.cache ? "on" : "off"}`);
  L.push(`${rodada.totalDeFerramentas} ferramentas declaradas`);
  L.push("=".repeat(72));
  L.push("");
  L.push(`ACERTO GERAL   ${acertos}/${r.length}  ${pct(acertos, r.length)}   ${barra(acertos, r.length)}`);
  L.push(
    `TOKENS         ${tokens.toLocaleString("pt-BR")} ` +
      `(entrada ${entrada.toLocaleString("pt-BR")} · saída ${saida.toLocaleString("pt-BR")})`,
  );
  L.push(
    `CACHE          ${cacheados.toLocaleString("pt-BR")} tokens lidos do cache ` +
      `(${pct(cacheados, entrada)} da entrada)`,
  );
  L.push(
    `CUSTO          US$ ${custo.toFixed(4)}` +
      (cacheados > 0
        ? `  (sem cache seria US$ ${custoSemCache.toFixed(4)} — economia de ${pct(custoSemCache - custo, custoSemCache)})`
        : ""),
  );
  L.push(
    `CUSTO/ACERTO   US$ ${acertos > 0 ? (custo / acertos).toFixed(4) : "—"} por tarefa certa`,
  );
  L.push(
    `TRUNCADAS      ${truncadasTotal} resposta(s) no teto de saída` +
      (truncadasTotal > 0 ? ` (${r.filter((x) => x.truncou).map((x) => x.id).join(", ")})` : ""),
  );
  L.push(
    `DURAÇÃO        ${(r.reduce((s, x) => s + x.duracaoMs, 0) / 1000 / 60).toFixed(1)} min · ` +
      `${(r.reduce((s, x) => s + x.duracaoMs, 0) / 1000 / Math.max(1, r.length)).toFixed(0)}s por tarefa`,
  );
  L.push(
    `CHAMADAS       ${chamadas} no total · ${(chamadas / Math.max(1, r.length)).toFixed(1)} por tarefa`,
  );
  if (falhas.length > 0) {
    L.push(`FALHAS DE EXECUÇÃO  ${falhas.length} (erro de infraestrutura, não do modelo)`);
  }
  if (rodada.lacunasDoAmbiente.length > 0) {
    L.push("");
    L.push("LACUNAS DO AMBIENTE (afetam o que pôde ser medido):");
    for (const lacuna of rodada.lacunasDoAmbiente) L.push(`  · ${lacuna}`);
  }

  L.push("");
  L.push("-".repeat(72));
  L.push("ACERTO POR CATEGORIA");
  L.push("-".repeat(72));
  const grupos = [...agrupar(r).entries()].sort((a, b) => a[0].localeCompare(b[0]));
  for (const [categoria, lista] of grupos) {
    const certos = lista.filter((x) => x.acertou).length;
    const media = lista.reduce((s, x) => s + x.chamadas, 0) / lista.length;
    L.push(
      `  ${categoria.padEnd(18)} ${String(certos).padStart(2)}/${String(lista.length).padEnd(2)} ` +
        `${pct(certos, lista.length).padStart(4)}  ${barra(certos, lista.length)}  ` +
        `${media.toFixed(1)} chamadas/tarefa`,
    );
  }

  L.push("");
  L.push("-".repeat(72));
  L.push("USO DE FERRAMENTAS");
  L.push("-".repeat(72));
  const contagem = new Map<string, number>();
  const tarefasQueUsaram = new Map<string, number>();
  for (const resultado of r) {
    for (const ferramenta of resultado.ferramentas) {
      contagem.set(ferramenta, (contagem.get(ferramenta) ?? 0) + 1);
    }
    for (const ferramenta of new Set(resultado.ferramentas)) {
      tarefasQueUsaram.set(ferramenta, (tarefasQueUsaram.get(ferramenta) ?? 0) + 1);
    }
  }
  const usadas = [...contagem.entries()].sort((a, b) => b[1] - a[1]);
  for (const [ferramenta, vezes] of usadas) {
    L.push(
      `  ${ferramenta.padEnd(26)} ${String(vezes).padStart(3)} chamada(s) ` +
        `em ${tarefasQueUsaram.get(ferramenta)} tarefa(s)`,
    );
  }

  // A lista das NUNCA chamadas sai das esperadas menos as usadas: é o achado
  // mais acionável do relatório — ferramenta que o modelo não escolhe é
  // ferramenta cuja descrição não a encontra.
  const esperadas = new Set(r.flatMap((x) => x.ferramentasEsperadas));
  const nunca = [...esperadas].filter((f) => !contagem.has(f));
  if (nunca.length > 0) {
    L.push("");
    L.push("  NUNCA CHAMADAS (embora alguma tarefa as esperasse):");
    for (const ferramenta of nunca) L.push(`    · ${ferramenta}`);
  }

  const errosPorFerramenta = new Map<string, string[]>();
  for (const resultado of r) {
    for (const erro of resultado.errosDeFerramenta) {
      const lista = errosPorFerramenta.get(erro.ferramenta) ?? [];
      lista.push(`${resultado.id}: ${erro.motivo.slice(0, 110)}`);
      errosPorFerramenta.set(erro.ferramenta, lista);
    }
  }
  if (errosPorFerramenta.size > 0) {
    L.push("");
    L.push("-".repeat(72));
    L.push("ERROS DE FERRAMENTA (argumento inválido, recusa, exceção)");
    L.push("-".repeat(72));
    for (const [ferramenta, erros] of errosPorFerramenta) {
      L.push(`  ${ferramenta} — ${erros.length} ocorrência(s)`);
      for (const erro of erros.slice(0, 4)) L.push(`      ${erro}`);
      if (erros.length > 4) L.push(`      … e mais ${erros.length - 4}`);
    }
  }

  const erradas = r.filter((x) => !x.acertou);
  if (erradas.length > 0) {
    L.push("");
    L.push("-".repeat(72));
    L.push(`TAREFAS QUE FALHARAM (${erradas.length})`);
    L.push("-".repeat(72));
    for (const tarefa of erradas) {
      L.push("");
      L.push(`  ${tarefa.id} · ${tarefa.categoria}`);
      L.push(`    pergunta: ${tarefa.pergunta}`);
      L.push(`    motivo:   ${tarefa.motivos.join(" | ")}`);
      if (tarefa.truncou) L.push("    ATENÇÃO:  resposta cortada pelo teto de tokens de saída");
      /*
        O rastro com ARGUMENTOS entra aqui, e não só os nomes das ferramentas.
        Numa falha de conteúdo — número que não bate — a primeira pergunta é
        sempre "o modelo pediu o recorte certo?", e o nome da ferramenta
        sozinho não responde. A resposta de cada chamada fica no .json, que é
        onde se confere se o número saiu da tool ou da cabeça dele.
      */
      if (tarefa.rastro.length === 0) {
        L.push("    caminho:  (nenhuma ferramenta chamada)");
      } else {
        L.push("    caminho:");
        for (const chamada of tarefa.rastro) {
          const args = JSON.stringify(chamada.argumentos);
          const marca = chamada.ok ? " " : "!";
          L.push(
            `      ${marca} ${chamada.ordem}. ${chamada.ferramenta}(${args.length > 110 ? args.slice(0, 110) + "…" : args})`,
          );
          if (chamada.erro) L.push(`          recusou: ${chamada.erro.slice(0, 100)}`);
        }
      }
      const trecho = tarefa.resposta.replace(/\s+/g, " ").slice(0, 260);
      L.push(`    resposta: ${trecho}${tarefa.resposta.length > 260 ? "…" : ""}`);
    }
  }

  const truncadas = r.filter((x) => x.truncou);
  if (truncadas.length > 0) {
    L.push("");
    L.push(
      `NOTA: ${truncadas.length} resposta(s) cortadas pelo teto de saída ` +
        `(${truncadas.map((t) => t.id).join(", ")}). Erro de corte não é erro de raciocínio — ` +
        "confira antes de tratar como regressão.",
    );
  }

  L.push("");
  return L.join("\n");
}
