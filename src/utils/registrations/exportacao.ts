/**
 * Saídas dos cadastros: formato do valor de cada métrica, rótulo das faixas, CSV dos
 * agregados por município e o modelo de CSV de importação. O CSV agregado não leva
 * dado pessoal; a linha de exemplo do modelo usa a capital vinda da configuração.
 */
import type { AnalysisBand } from "../../types/analysis";
import { ESTADO } from "../../config/estado.ts";
import type { RegistrationMetricId, RegistrationModel, RegistrationState } from "../../types/registrations";
import { createCsv, formatCsvDecimal } from "../csv.ts";
import { formatDecimal, formatInteger } from "../electorate.ts";
import { REGISTRATION_SOURCE_LABELS, REGISTRATION_STATUS_LABELS, REGISTRATION_WINDOW_LABELS } from "./rotulos.ts";

export function formatRegistrationMetricValue(
  metricId: RegistrationMetricId,
  value: number,
) {
  return metricId === "rate"
    ? `${formatDecimal(value)} / 10 mil`
    : formatInteger(Math.round(value));
}

export function getRegistrationRangeLabel(
  metricId: RegistrationMetricId,
  thresholds: number[],
  band: AnalysisBand,
) {
  const format = (value: number) => formatRegistrationMetricValue(metricId, value);
  if (band === 0) return `Até ${format(thresholds[0] ?? 0)}`;
  if (band === 4) return `Acima de ${format(thresholds[3] ?? 0)}`;
  return `> ${format(thresholds[band - 1] ?? 0)} até ${format(thresholds[band] ?? 0)}`;
}

export function createRegistrationAggregateCsv(
  model: RegistrationModel,
  state: RegistrationState,
) {
  const headers = [
    "data_referencia",
    "codigo_ibge",
    "municipio",
    "metrica",
    "valor",
    "cadastros_no_recorte",
    "cadastros_ultimos_30_dias",
    "acompanhamentos_pendentes",
    "cadastros_por_10_mil_eleitores",
    "faixa_quintil",
    "posicao_estado",
    "janela",
    "fontes",
    "status",
  ];
  const rows = model.filteredItems.map((item) => [
    model.referenceDate,
    item.municipality.ibgeCode,
    item.municipality.name,
    model.metricLabel,
    formatCsvDecimal(item.value),
    item.total,
    item.recent,
    item.pending,
    formatCsvDecimal(item.rate),
    item.band === null ? "" : item.band + 1,
    item.rank,
    REGISTRATION_WINDOW_LABELS[state.window],
    state.sources.map((source) => REGISTRATION_SOURCE_LABELS[source]).join(" | "),
    state.statuses.map((status) => REGISTRATION_STATUS_LABELS[status]).join(" | "),
  ]);
  return createCsv(headers, rows);
}

function cepDeExemplo(): string {
  const inicio = String(ESTADO.cepFaixas[0][0]).padStart(8, "0");
  return `${inicio.slice(0, 5)}-${inicio.slice(5)}`;
}

function coordenadaDeExemplo(valor: number): string {
  return valor.toFixed(3).replace(".", ",");
}

export function createRegistrationImportTemplateCsv() {
  return createCsv(
    [
      "referencia_externa_opcional",
      "cep",
      "codigo_ibge",
      "municipio",
      "bairro",
      "latitude_opcional",
      "longitude_opcional",
      "fonte",
      "acompanhamento",
      "consentimento_em",
      "canal_consentimento",
      "versao_consentimento",
      "retencao_ate",
    ],
    [
      [
        "CRM-0001",
        cepDeExemplo(),
        ESTADO.capital.codigoIbge,
        ESTADO.capital.nome,
        "Centro",
        coordenadaDeExemplo(ESTADO.centro.lat),
        coordenadaDeExemplo(ESTADO.centro.lng),
        "field",
        "pending",
        "2026-08-14T12:00:00Z",
        "ficha_de_campo",
        "v1",
        "2027-08-14",
      ],
    ],
  );
}
