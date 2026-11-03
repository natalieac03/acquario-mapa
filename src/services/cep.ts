/**
 * Consulta de CEP no ViaCEP. A resposta é validada campo a campo (campo de texto
 * de outro tipo vira texto vazio) e CEP de fora do estado configurado é recusado
 * com OUTSIDE_STATE; cancelamento (AbortError) passa adiante sem virar erro.
 */
import { getCepDigits } from "../utils/search.ts";
import { ESTADO } from "../config/estado.ts";

export type ViaCepResult = {
  cep: string;
  logradouro: string;
  complemento: string;
  bairro: string;
  localidade: string;
  uf: string;
  ibge: string;
};

export class CepLookupError extends Error {
  readonly code:
    | "INVALID_CEP"
    | "NOT_FOUND"
    | "OUTSIDE_STATE"
    | "INVALID_RESPONSE"
    | "NETWORK";

  constructor(
    message: string,
    code:
      | "INVALID_CEP"
      | "NOT_FOUND"
      | "OUTSIDE_STATE"
      | "INVALID_RESPONSE"
      | "NETWORK",
  ) {
    super(message);
    this.name = "CepLookupError";
    this.code = code;
  }
}

function texto(raw: Record<string, unknown>, campo: string) {
  const valor = raw[campo];
  return typeof valor === "string" ? valor : "";
}

export function parseViaCepResponse(data: unknown): ViaCepResult {
  if (!data || typeof data !== "object") {
    throw new CepLookupError(
      "O serviço retornou uma resposta inválida.",
      "INVALID_RESPONSE",
    );
  }

  const raw = data as Record<string, unknown>;

  if (raw.erro === true || raw.erro === "true") {
    throw new CepLookupError("CEP não encontrado.", "NOT_FOUND");
  }

  const cep = texto(raw, "cep");
  const localidade = texto(raw, "localidade");
  const uf = texto(raw, "uf");
  const ibge = texto(raw, "ibge");

  if (uf && uf !== ESTADO.uf) {
    throw new CepLookupError(
      `Este serviço cobre apenas ${ESTADO.nome}.`,
      "OUTSIDE_STATE",
    );
  }

  if (!cep || !localidade || !uf || !ibge || !/^\d{7}$/.test(ibge)) {
    throw new CepLookupError(
      "O CEP retornou dados municipais incompletos.",
      "INVALID_RESPONSE",
    );
  }

  return {
    cep,
    logradouro: texto(raw, "logradouro"),
    complemento: texto(raw, "complemento"),
    bairro: texto(raw, "bairro"),
    localidade,
    uf,
    ibge,
  };
}

export async function lookupCep(value: string, signal?: AbortSignal) {
  const digits = getCepDigits(value);

  if (digits.length !== 8) {
    throw new CepLookupError("Digite um CEP com 8 números.", "INVALID_CEP");
  }

  let response: Response;

  try {
    response = await fetch(`https://viacep.com.br/ws/${digits}/json/`, {
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }

    throw new CepLookupError(
      "Não foi possível consultar o CEP agora.",
      "NETWORK",
    );
  }

  if (!response.ok) {
    throw new CepLookupError(
      "O serviço de CEP não respondeu como esperado.",
      "NETWORK",
    );
  }

  return parseViaCepResponse(await response.json());
}
