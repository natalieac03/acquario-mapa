/**
 * Formatadores (utils/format.ts) e estatística (utils/stats.ts) compartilhados.
 *
 * - Os formatadores que existiam espalhados ficam reproduzidos aqui como referência:
 *   a troca não pode mudar um caractere do que aparece na tela ou no relatório
 *   (variação já arredondada a 1 casa sai igual ao toLocaleString).
 * - quantil é o tipo 7, o mesmo do R/NumPy (1..10 -> Q1 = 3,25), e não reordena a
 *   amostra original.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { decimalFixo, decimalPt, inteiro, moeda, percentual } from "../../src/utils/format.ts";
import { mediana, quantil, quantilOrdenado } from "../../src/utils/stats.ts";

const REFERENCIA = {
  inteiro: new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }),
  decimal: new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 1 }),
};
const VALORES = [0, 1, -1, 0.04, 0.05, 0.25, 12.345, 999.95, 1234.5, -5432.1, 1_016_153, 3.14159];

test("inteiro e decimalPt repetem os formatadores antigos", () => {
  for (const valor of VALORES) {
    assert.equal(inteiro(valor), REFERENCIA.inteiro.format(valor), String(valor));
    assert.equal(decimalPt(valor), REFERENCIA.decimal.format(valor), String(valor));
  }
});

test("decimalFixo repete o formatador de casas fixas do relatório e do PDF", () => {
  for (const casas of [0, 1, 2, 3]) {
    const referencia = new Intl.NumberFormat("pt-BR", {
      minimumFractionDigits: casas,
      maximumFractionDigits: casas,
    });
    for (const valor of VALORES) {
      assert.equal(decimalFixo(valor, casas), referencia.format(valor), `${valor}/${casas}`);
    }
  }
});

test("percentual com e sem sinal repete a montagem manual", () => {
  for (const valor of VALORES) {
    assert.equal(percentual(valor), `${REFERENCIA.decimal.format(valor)}%`);
    assert.equal(
      percentual(valor, { sinal: true }),
      `${valor > 0 ? "+" : ""}${REFERENCIA.decimal.format(valor)}%`,
    );
  }
  for (const valor of [12.3, -4.5, 0, 100]) {
    assert.equal(percentual(valor, { sinal: true }), `${valor > 0 ? "+" : ""}${valor.toLocaleString("pt-BR")}%`);
  }
});

test("moeda em reais sem centavos", () => {
  assert.equal(
    moeda(1234.6),
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(1234.6),
  );
});

test("quantil tipo 7 e mediana", () => {
  assert.equal(quantil([], 0.5), null);
  assert.equal(quantilOrdenado([], 0.5), null);
  assert.equal(quantil([7], 0.25), 7);
  const ate10 = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
  assert.equal(quantil(ate10, 0.25), 3.25);
  assert.equal(quantil(ate10, 0.75), 7.75);
  assert.equal(quantilOrdenado([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0.5), 5.5);
  assert.equal(mediana([]), null);
  assert.equal(mediana([3, 1, 2]), 2);
  assert.equal(mediana([4, 1, 3, 2]), 2.5);
  const original = [3, 1, 2];
  quantil(original, 0.5);
  assert.deepEqual(original, [3, 1, 2]);
});
