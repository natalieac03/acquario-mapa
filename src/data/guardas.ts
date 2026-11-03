/**
 * Guardas de tipo combináveis para validar JSON em tempo de execução.
 *
 * - Cada guarda é um predicado (`valor is T`): se passa, o valor ganha o tipo sem
 *   `as`. O tipo inferido de `objeto({...})` precisa ser atribuível ao do domínio,
 *   então campo esquecido no validador vira erro de compilação; chave cujo tipo
 *   aceita undefined vira opcional, como nos tipos do domínio.
 * - Na falha, a primeira divergência fica em `erros` com o caminho do campo
 *   (ex.: "electorate.json.municipalities.<ibge>.gender.female") e o arquivo
 *   falha alto com DadoInvalidoError.
 * - numero só aceita finito (NaN e Infinity não existem em JSON). objeto aceita
 *   campos a mais (o JSON pode trazer extras); registro é dicionário de chave
 *   livre e chavesFixas exige todas as chaves, como nos valores de indicador.
 * - ehPendente: placeholder sem dado gerado (metadata.status === "pendente").
 */
export type Guarda<T> = (valor: unknown, caminho: string, erros: string[]) => valor is T;

type TipoDa<G> = G extends Guarda<infer T> ? T : never;
type Forma = Record<string, Guarda<unknown>>;
type Simplificar<T> = { [K in keyof T]: T[K] } & {};
type ObjetoDe<F extends Forma> = Simplificar<
  {
    [K in keyof F as undefined extends TipoDa<F[K]> ? never : K]: TipoDa<F[K]>;
  } & {
    [K in keyof F as undefined extends TipoDa<F[K]> ? K : never]?: TipoDa<F[K]>;
  }
>;

function falha(erros: string[], caminho: string, esperado: string, valor: unknown): false {
  const recebido = valor === null ? "null" : Array.isArray(valor) ? "lista" : typeof valor;
  erros.push(`${caminho}: esperado ${esperado}, veio ${recebido}`);
  return false;
}

export function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

export const texto: Guarda<string> = (valor, caminho, erros): valor is string =>
  typeof valor === "string" || falha(erros, caminho, "texto", valor);

export const numero: Guarda<number> = (valor, caminho, erros): valor is number =>
  (typeof valor === "number" && Number.isFinite(valor)) ||
  falha(erros, caminho, "número", valor);

export const booleano: Guarda<boolean> = (valor, caminho, erros): valor is boolean =>
  typeof valor === "boolean" || falha(erros, caminho, "booleano", valor);

export function literal<const V extends readonly string[]>(...valores: V): Guarda<V[number]> {
  return (valor, caminho, erros): valor is V[number] =>
    (typeof valor === "string" && valores.includes(valor)) ||
    falha(erros, caminho, valores.join(" | "), valor);
}

export function nulo<T>(guarda: Guarda<T>): Guarda<T | null> {
  return (valor, caminho, erros): valor is T | null =>
    valor === null || guarda(valor, caminho, erros);
}

export function opcional<T>(guarda: Guarda<T>): Guarda<T | undefined> {
  return (valor, caminho, erros): valor is T | undefined =>
    valor === undefined || guarda(valor, caminho, erros);
}

export function lista<T>(guarda: Guarda<T>): Guarda<T[]> {
  return (valor, caminho, erros): valor is T[] =>
    Array.isArray(valor)
      ? valor.every((item, indice) => guarda(item, `${caminho}[${indice}]`, erros))
      : falha(erros, caminho, "lista", valor);
}

export function registro<T>(guarda: Guarda<T>): Guarda<Record<string, T>> {
  return (valor, caminho, erros): valor is Record<string, T> =>
    ehObjeto(valor)
      ? Object.entries(valor).every(([chave, item]) => guarda(item, `${caminho}.${chave}`, erros))
      : falha(erros, caminho, "objeto", valor);
}

export function chavesFixas<const K extends readonly string[], T>(
  chaves: K,
  guarda: Guarda<T>,
): Guarda<Record<K[number], T>> {
  return (valor, caminho, erros): valor is Record<K[number], T> =>
    ehObjeto(valor)
      ? chaves.every((chave) => guarda(valor[chave], `${caminho}.${chave}`, erros))
      : falha(erros, caminho, "objeto", valor);
}

export function objeto<F extends Forma>(forma: F): Guarda<ObjetoDe<F>> {
  return (valor, caminho, erros): valor is ObjetoDe<F> =>
    ehObjeto(valor)
      ? Object.entries(forma).every(([chave, guarda]) =>
          guarda(valor[chave], `${caminho}.${chave}`, erros),
        )
      : falha(erros, caminho, "objeto", valor);
}

export class DadoInvalidoError extends Error {
  constructor(arquivo: string, erros: string[]) {
    super(`${arquivo} não tem o formato esperado: ${erros[0] ?? "formato desconhecido"}`);
    this.name = "DadoInvalidoError";
  }
}

export function ehPendente(valor: unknown): valor is { metadata: Record<string, unknown> } {
  return ehObjeto(valor) && ehObjeto(valor.metadata) && valor.metadata.status === "pendente";
}
