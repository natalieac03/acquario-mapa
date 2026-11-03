/**
 * Contrato das ferramentas (`shared/agent-tools.json`, o mesmo do backend), limites
 * e validação dos argumentos que o modelo envia.
 *
 * - O contrato é validado na carga do módulo: formato errado falha aqui, não no
 *   meio de uma conversa com o modelo.
 * - LIMITE_MAXIMO_LINHAS: teto por consulta, porque o retorno é lido por um modelo
 *   de janela finita. Truncar é permitido; truncar em silêncio, nunca.
 * - K_ANONIMATO_MINIMO = 5: piso dos cadastros; mesmo que a base declare limiar
 *   menor, nunca sai grupo com menos de 5 pessoas.
 * - Validação: subconjunto de JSON Schema draft-07, sem dependência. Cada validador
 *   de tipo diz se encerra a checagem (tipo errado encerra; texto e booleano de
 *   tipo certo seguem para o `enum`). Lista de erros vazia = argumento válido.
 */
import contratoJson from "../../../shared/agent-tools.json" with { type: "json" };
import { parseContratoFerramentas } from "../../data/parsers.ts";
import type { DefinicaoFerramenta, EsquemaJson } from "../../types/agent";

const contrato = parseContratoFerramentas(contratoJson);

export const FERRAMENTAS_AGENTE: DefinicaoFerramenta[] = contrato.tools;
export const VERSAO_CONTRATO_FERRAMENTAS = contrato.schemaVersion;

export const LIMITE_MAXIMO_LINHAS = 50;
export const LIMITE_PADRAO_LINHAS = 10;

export const K_ANONIMATO_MINIMO = 5;

export function obterDefinicaoFerramenta(nome: string) {
  return FERRAMENTAS_AGENTE.find((ferramenta) => ferramenta.name === nome) ?? null;
}

type Validacao = { valor: unknown; esquema: EsquemaJson; caminho: string; erros: string[] };

type Validador = (validacao: Validacao, encontrado: string) => boolean;

function tipoDoValor(valor: unknown) {
  if (valor === null) return "null";
  if (Array.isArray(valor)) return "array";
  return typeof valor;
}

function naoEhNumeroFinito(valor: unknown) {
  return typeof valor !== "number" || !Number.isFinite(valor);
}

function dentro(caminho: string, chave: string) {
  return `${caminho}${caminho ? "." : ""}${chave}`;
}

function validarObjeto({ valor, esquema, caminho, erros }: Validacao, encontrado: string) {
  if (encontrado !== "object") {
    erros.push(`${caminho} deveria ser um objeto, veio ${encontrado}`);
    return true;
  }
  const registro = valor as Record<string, unknown>;
  for (const obrigatorio of esquema.required ?? []) {
    if (registro[obrigatorio] === undefined) erros.push(`${dentro(caminho, obrigatorio)} é obrigatório`);
  }
  if (esquema.additionalProperties === false) {
    for (const chave of Object.keys(registro)) {
      if (!esquema.properties || !(chave in esquema.properties)) {
        erros.push(`${dentro(caminho, chave)} não é um argumento aceito`);
      }
    }
  }
  for (const [chave, subEsquema] of Object.entries(esquema.properties ?? {})) {
    if (registro[chave] === undefined) continue;
    validarValor({ valor: registro[chave], esquema: subEsquema, caminho: dentro(caminho, chave), erros });
  }
  return true;
}

function validarLista({ valor, esquema, caminho, erros }: Validacao, encontrado: string) {
  if (encontrado !== "array") {
    erros.push(`${caminho} deveria ser uma lista, veio ${encontrado}`);
    return true;
  }
  const lista = valor as unknown[];
  if (esquema.minItems !== undefined && lista.length < esquema.minItems) {
    erros.push(`${caminho} precisa de pelo menos ${esquema.minItems} item(ns)`);
  }
  if (esquema.maxItems !== undefined && lista.length > esquema.maxItems) {
    erros.push(`${caminho} aceita no máximo ${esquema.maxItems} item(ns)`);
  }
  if (esquema.items) {
    const itens = esquema.items;
    lista.forEach((item, indice) =>
      validarValor({ valor: item, esquema: itens, caminho: `${caminho}[${indice}]`, erros }),
    );
  }
  return true;
}

function validarNumero({ valor, esquema, caminho, erros }: Validacao, encontrado: string) {
  if (naoEhNumeroFinito(valor)) {
    erros.push(`${caminho} deveria ser um número, veio ${encontrado}`);
    return true;
  }
  const numero = valor as number;
  if (esquema.type === "integer" && !Number.isInteger(numero)) {
    erros.push(`${caminho} deveria ser um número inteiro`);
  }
  if (esquema.minimum !== undefined && numero < esquema.minimum) {
    erros.push(`${caminho} deveria ser no mínimo ${esquema.minimum}`);
  }
  if (esquema.maximum !== undefined && numero > esquema.maximum) {
    erros.push(`${caminho} deveria ser no máximo ${esquema.maximum}`);
  }
  return true;
}

function validarPrimitivo(esperado: string, rotulo: string): Validador {
  return ({ caminho, erros }, encontrado) => {
    if (encontrado === esperado) return false;
    erros.push(`${caminho} deveria ser ${rotulo}, veio ${encontrado}`);
    return true;
  };
}

const VALIDADORES: Record<string, Validador> = {
  object: validarObjeto,
  array: validarLista,
  integer: validarNumero,
  number: validarNumero,
  string: validarPrimitivo("string", "texto"),
  boolean: validarPrimitivo("boolean", "booleano"),
};

function validarValor(validacao: Validacao) {
  const { valor, esquema, caminho, erros } = validacao;
  const validador = esquema.type ? VALIDADORES[esquema.type] : undefined;
  if (validador?.(validacao, tipoDoValor(valor))) return;
  if (esquema.enum && !esquema.enum.includes(valor)) {
    erros.push(`${caminho} aceita apenas: ${esquema.enum.map(String).join(", ")}`);
  }
}

export function validarArgumentos(esquema: EsquemaJson, argumentos: unknown): string[] {
  const erros: string[] = [];
  validarValor({ valor: argumentos ?? {}, esquema, caminho: "", erros });
  return erros;
}
