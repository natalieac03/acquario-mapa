/** Fontes, situações de acompanhamento, janelas e métricas dos cadastros, com seus rótulos. */
import type { RegistrationFollowUpStatus, RegistrationMetricId, RegistrationSource, RegistrationWindow } from "../../types/registrations";

export const REGISTRATION_SOURCES: RegistrationSource[] = [
  "field",
  "event",
  "digital",
  "referral",
];

export const REGISTRATION_STATUSES: RegistrationFollowUpStatus[] = [
  "pending",
  "contacted",
  "completed",
  "revoked",
];

export const REGISTRATION_SOURCE_LABELS: Record<RegistrationSource, string> = {
  field: "Campo",
  event: "Evento",
  digital: "Digital",
  referral: "Indicação",
};

export const REGISTRATION_STATUS_LABELS: Record<
  RegistrationFollowUpStatus,
  string
> = {
  pending: "Pendente",
  contacted: "Contatado",
  completed: "Concluído",
  revoked: "Consentimento revogado",
};

export const REGISTRATION_WINDOW_LABELS: Record<RegistrationWindow, string> = {
  "30": "Últimos 30 dias",
  "90": "Últimos 90 dias",
  all: "Todo o histórico",
};

export const REGISTRATION_METRICS: Array<{
  id: RegistrationMetricId;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: "total",
    label: "Cadastros no recorte",
    shortLabel: "Cadastros",
    description: "Quantidade de cadastros consentidos que atendem aos filtros.",
  },
  {
    id: "rate",
    label: "Cadastros por 10 mil eleitores",
    shortLabel: "Por 10 mil",
    description:
      "Cadastros no recorte a cada 10 mil pessoas do eleitorado municipal.",
  },
  {
    id: "recent",
    label: "Cadastros recentes",
    shortLabel: "Últimos 30 dias",
    description:
      "Cadastros do recorte criados nos 30 dias anteriores à data de referência.",
  },
];
