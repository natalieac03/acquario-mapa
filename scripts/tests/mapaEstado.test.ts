/**
 * Contextos de estado do mapa (camada, seleção, pedidos de aba) e store de hover.
 *
 * - Selecionar o mesmo município de novo ainda é um evento novo (o painel reage).
 * - A sequência de eventos só cresce: um evento futuro nunca repete número já visto.
 * - O store de hover só avisa quando o valor muda.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  SELECAO_INICIAL,
  camadaEfetiva,
  estadoInicialDaUi,
  reducerDaCamada,
  reducerDaSelecao,
  reducerDaUi,
} from "../../src/components/mapa/contextos.ts";
import { criarStoreDeHover } from "../../src/components/mapa/hoverStore.ts";

const MUNICIPIO = { id: "5208707", name: "Goiânia", metrics: null };

test("camada: troca, seletor alterna e fecha; mesma camada não gera estado novo", () => {
  const inicial = { camada: "analysis" as const, seletorAberto: false };
  assert.equal(reducerDaCamada(inicial, { tipo: "trocarCamada", camada: "analysis" }), inicial);
  const aberto = reducerDaCamada(inicial, { tipo: "alternarSeletor" });
  assert.equal(aberto.seletorAberto, true);
  assert.equal(reducerDaCamada(aberto, { tipo: "fecharSeletor" }).seletorAberto, false);
  assert.equal(reducerDaCamada(inicial, { tipo: "fecharSeletor" }), inicial);
  assert.equal(reducerDaCamada(inicial, { tipo: "trocarCamada", camada: "polling" }).camada, "polling");
});

test("camada sem dado ou fora da vitrine cai na padrão", () => {
  const regras = { permitida: () => true, eleicaoPendente: false, candidataPendente: false };
  assert.equal(camadaEfetiva("election", regras), "election");
  assert.equal(camadaEfetiva("election", { ...regras, eleicaoPendente: true }), "analysis");
  assert.equal(camadaEfetiva("candidato", { ...regras, candidataPendente: true }), "analysis");
  assert.equal(
    camadaEfetiva("registration", { ...regras, permitida: (camada) => camada !== "registration" }),
    "analysis",
  );
});

test("seleção: evento com sequência crescente; limpar zera marcador e local", () => {
  const a = reducerDaSelecao(SELECAO_INICIAL, { tipo: "selecionar", municipio: MUNICIPIO, fonte: "map", em: 1 });
  const b = reducerDaSelecao(a, { tipo: "selecionar", municipio: MUNICIPIO, fonte: "map", em: 2 });
  assert.equal(a.selectionEvent?.sequence, 1);
  assert.equal(b.selectionEvent?.sequence, 2);
  assert.deepEqual(b.selected, MUNICIPIO);

  const marcado = reducerDaSelecao(b, {
    tipo: "marcarBusca",
    marcador: { kind: "place", title: "x", address: "y", position: { lat: 0, lng: 0 } },
    local: null,
  });
  const limpo = reducerDaSelecao(marcado, { tipo: "limpar" });
  assert.equal(limpo.selected, null);
  assert.equal(limpo.selectionEvent, null);
  assert.equal(limpo.searchMarker, null);
  assert.equal(reducerDaSelecao(limpo, { tipo: "selecionar", municipio: MUNICIPIO, fonte: "map", em: 3 }).selectionEvent?.sequence, 3);
  assert.equal(reducerDaSelecao(limpo, { tipo: "reiniciarBusca" }).searchResetKey, 1);
});

test("pedidos de aba: cada pedido incrementa só a sua aba; link abre a seleção", () => {
  assert.equal(estadoInicialDaUi(false).pedidos.selection, 0);
  assert.equal(estadoInicialDaUi(true).pedidos.selection, 1);
  const um = reducerDaUi(estadoInicialDaUi(false), { tipo: "abrirAba", aba: "polling" });
  const dois = reducerDaUi(um, { tipo: "abrirAba", aba: "polling" });
  assert.equal(dois.pedidos.polling, 2);
  assert.equal(dois.pedidos.analysis, 0);
});

test("store de hover avisa só quando o valor muda", () => {
  const store = criarStoreDeHover<string | null>(null);
  let avisos = 0;
  const cancelar = store.assinar(() => avisos++);
  store.definir("a");
  store.definir("a");
  store.definir(null);
  assert.equal(avisos, 2);
  cancelar();
  store.definir("b");
  assert.equal(avisos, 2);
  assert.equal(store.ler(), "b");
});
