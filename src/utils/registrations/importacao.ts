/**
 * Importação de cadastros por CSV (";", aspas duplas) e conversão para registro local.
 * - Cada linha valida pertencimento ao estado, fonte e acompanhamento; a mensagem de
 *   erro leva a linha do arquivo.
 * - Pertencimento ao estado vem de ESTADO (a mesma regra que o backend aplica), nunca
 *   de regex fixa de CEP.
 * - Coordenada com o apóstrofo anti-injeção de CSV exportado antes é aceita.
 */
import type { CampaignRegistration, RegistrationCreateInput, RegistrationFollowUpStatus, RegistrationSource } from "../../types/registrations";
import { cepPertenceAoEstado, codigoIbgeDoEstado } from "../../config/estado.ts";
import { REGISTRATION_SOURCES } from "./rotulos.ts";

function parseDelimitedLine(line: string) {
  const cells: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === ";" && !quoted) {
      cells.push(value.trim());
      value = "";
    } else {
      value += character;
    }
  }
  cells.push(value.trim());
  return cells;
}

function parseOptionalCoordinate(value: string) {
  if (!value) return null;
  const cleaned = value.replace(/^'/, "").replace(",", ".");
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

const COLUNAS_OBRIGATORIAS = [
  "cep",
  "codigo_ibge",
  "municipio",
  "bairro",
  "fonte",
  "acompanhamento",
  "consentimento_em",
  "canal_consentimento",
  "versao_consentimento",
  "retencao_ate",
];

type Celula = (nome: string) => string | undefined;

function validarLinha(celula: Celula, numeroDaLinha: number) {
  const source = celula("fonte") as RegistrationSource;
  const followUpStatus = celula("acompanhamento") as Exclude<
    RegistrationFollowUpStatus,
    "revoked"
  >;
  const cep = (celula("cep") ?? "").replace(/\D/g, "");
  const municipalityId = celula("codigo_ibge") ?? "";
  if (!cepPertenceAoEstado(cep) || !codigoIbgeDoEstado(municipalityId)) {
    throw new Error(`Linha ${numeroDaLinha}: CEP ou código IBGE inválido.`);
  }
  if (!REGISTRATION_SOURCES.includes(source)) {
    throw new Error(`Linha ${numeroDaLinha}: fonte inválida.`);
  }
  if (!["pending", "contacted", "completed"].includes(followUpStatus)) {
    throw new Error(`Linha ${numeroDaLinha}: acompanhamento inválido.`);
  }
  return { source, followUpStatus, cep, municipalityId };
}

function cadastroDaLinha(celula: Celula, numeroDaLinha: number): RegistrationCreateInput {
  const { source, followUpStatus, cep, municipalityId } = validarLinha(celula, numeroDaLinha);
  const latitude = parseOptionalCoordinate(celula("latitude_opcional") ?? "");
  const longitude = parseOptionalCoordinate(celula("longitude_opcional") ?? "");
  return {
    externalReference: celula("referencia_externa_opcional") || undefined,
    cep,
    municipalityId,
    municipalityName: celula("municipio") ?? "",
    neighborhood: celula("bairro") ?? "",
    latitude,
    longitude,
    geocodePrecision:
      latitude !== null && longitude !== null ? "cep_centroid" : "municipality",
    source,
    followUpStatus,
    consentAt: celula("consentimento_em") ?? "",
    consentChannel: celula("canal_consentimento") ?? "",
    consentVersion: celula("versao_consentimento") ?? "",
    retentionUntil: celula("retencao_ate") ?? "",
  };
}

export function parseRegistrationImportCsv(content: string) {
  const lines = content
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((line) => line.trim());
  if (lines.length < 2) throw new Error("O CSV não possui linhas de cadastro.");
  const headers = parseDelimitedLine(lines[0]);
  for (const header of COLUNAS_OBRIGATORIAS) {
    if (!headers.includes(header)) throw new Error(`Coluna obrigatória ausente: ${header}.`);
  }
  const index = (name: string) => headers.indexOf(name);
  return lines.slice(1).map((line, rowIndex): RegistrationCreateInput => {
    const values = parseDelimitedLine(line);
    return cadastroDaLinha((nome) => values[index(nome)], rowIndex + 2);
  });
}

export function toLocalRegistration(
  input: RegistrationCreateInput,
  id: string,
): CampaignRegistration {
  const now = new Date().toISOString();
  return {
    id,
    municipalityId: input.municipalityId,
    municipalityName: input.municipalityName,
    cepPrefix: input.cep.replace(/\D/g, "").slice(0, 5),
    neighborhood: input.neighborhood || "Bairro não informado",
    latitude:
      input.latitude === null || input.latitude === undefined
        ? null
        : Number(input.latitude.toFixed(3)),
    longitude:
      input.longitude === null || input.longitude === undefined
        ? null
        : Number(input.longitude.toFixed(3)),
    geocodePrecision: input.geocodePrecision,
    source: input.source,
    followUpStatus: input.followUpStatus,
    consentAt: input.consentAt,
    consentChannel: input.consentChannel,
    consentVersion: input.consentVersion,
    retentionUntil: input.retentionUntil,
    createdAt: now,
    revokedAt: null,
  };
}
