/**
 * Formulário de inclusão, importação e downloads do painel de cadastros: o estado de
 * cada campo, a localização do CEP e a mensagem de retorno.
 *
 * - useRetorno guarda ocupado + mensagem; `executar` é o try/catch/finally comum a
 *   todas as operações.
 * - O envio exige CEP localizado e consentimento confirmado antes de salvar.
 */
import { useRef, useState, type FormEvent } from "react";
import { ESTADO } from "../../../config/estado.ts";
import { lookupCep } from "../../../services/cep";
import type { MunicipalityProfile } from "../../../types/electorate";
import type {
  RegistrationCreateInput,
  RegistrationFollowUpStatus,
  RegistrationModel,
  RegistrationSource,
  RegistrationState,
} from "../../../types/registrations";
import { downloadTextFile } from "../../../utils/browser";
import { formatInteger } from "../../../utils/electorate";
import {
  createRegistrationAggregateCsv,
  createRegistrationImportTemplateCsv,
  parseRegistrationImportCsv,
} from "../../../utils/registrations/index.ts";

type ResolvedCep = {
  cep: string;
  municipalityId: string;
  municipalityName: string;
  neighborhood: string;
  latitude: number | null;
  longitude: number | null;
};

function oneYearFromToday() {
  const date = new Date();
  date.setFullYear(date.getFullYear() + 1);
  return date.toISOString().slice(0, 10);
}

async function geocodeCep(
  address: string,
): Promise<{ latitude: number; longitude: number } | null> {
  if (typeof google === "undefined" || !google.maps?.Geocoder) return null;
  try {
    const response = await new google.maps.Geocoder().geocode({ address });
    const location = response.results[0]?.geometry.location;
    return location
      ? {
          latitude: Number(location.lat().toFixed(3)),
          longitude: Number(location.lng().toFixed(3)),
        }
      : null;
  } catch {
    return null;
  }
}

async function resolverCep(
  cep: string,
  municipalityById: Record<string, MunicipalityProfile>,
): Promise<ResolvedCep> {
  const result = await lookupCep(cep);
  const municipality = municipalityById[result.ibge];
  if (!municipality) throw new Error(`O município do CEP não está na base ${ESTADO.de}.`);
  const coordinates = await geocodeCep(
    [result.cep, result.logradouro, result.bairro, result.localidade, ESTADO.uf]
      .filter(Boolean)
      .join(", "),
  );
  return {
    cep: result.cep.replace(/\D/g, ""),
    municipalityId: municipality.ibgeCode,
    municipalityName: municipality.name,
    neighborhood: result.bairro || "Bairro não informado",
    latitude: coordinates?.latitude ?? null,
    longitude: coordinates?.longitude ?? null,
  };
}

function prepararImportacao(
  texto: string,
  municipalityById: Record<string, MunicipalityProfile>,
): RegistrationCreateInput[] {
  return parseRegistrationImportCsv(texto).map((item) => {
    const municipality = municipalityById[item.municipalityId];
    if (!municipality) {
      throw new Error(`Município IBGE ${item.municipalityId} não existe na base.`);
    }
    return { ...item, municipalityName: municipality.name };
  });
}

function baixarAgregado(model: RegistrationModel, state: RegistrationState): string {
  downloadTextFile(
    createRegistrationAggregateCsv(model, state),
    `cadastros-agregados-${ESTADO.uf.toLowerCase()}-${model.referenceDate}.csv`,
    "text/csv;charset=utf-8",
  );
  return `${model.filteredItems.length} municípios exportados; nenhuma pessoa foi exportada.`;
}

function baixarModelo(): string {
  downloadTextFile(
    createRegistrationImportTemplateCsv(),
    "modelo-importacao-cadastros-dia11.csv",
    "text/csv;charset=utf-8",
  );
  return "Modelo CSV baixado.";
}

function useCamposDoCadastro() {
  const [showForm, setShowForm] = useState(false);
  const [cep, setCep] = useState("");
  const [externalReference, setExternalReference] = useState("");
  const [source, setSource] = useState<RegistrationSource>("field");
  const [followUpStatus, setFollowUpStatus] = useState<
    Exclude<RegistrationFollowUpStatus, "revoked">
  >("pending");
  const [consentChannel, setConsentChannel] = useState("formulario_web");
  const [consentVersion, setConsentVersion] = useState("v1");
  const [retentionUntil, setRetentionUntil] = useState(oneYearFromToday);
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [resolvedCep, setResolvedCep] = useState<ResolvedCep | null>(null);
  return {
    showForm, setShowForm, cep, setCep, externalReference, setExternalReference, source, setSource,
    followUpStatus, setFollowUpStatus, consentChannel, setConsentChannel, consentVersion, setConsentVersion,
    retentionUntil, setRetentionUntil, consentConfirmed, setConsentConfirmed, resolvedCep, setResolvedCep,
  };
}

type CamposDoCadastro = ReturnType<typeof useCamposDoCadastro>;

function montarCadastro(
  resolvido: ResolvedCep,
  campos: CamposDoCadastro,
): RegistrationCreateInput {
  return {
    externalReference: campos.externalReference || undefined,
    municipalityId: resolvido.municipalityId,
    municipalityName: resolvido.municipalityName,
    cep: resolvido.cep,
    neighborhood: resolvido.neighborhood,
    latitude: resolvido.latitude,
    longitude: resolvido.longitude,
    geocodePrecision:
      resolvido.latitude === null ? "municipality" : "cep_centroid",
    source: campos.source,
    followUpStatus: campos.followUpStatus,
    consentAt: new Date().toISOString(),
    consentChannel: campos.consentChannel,
    consentVersion: campos.consentVersion,
    retentionUntil: campos.retentionUntil,
  };
}

type Execucao = {
  erroPadrao: string;
  aoFalhar?: () => void;
  aoTerminar?: () => void;
};

function useRetorno() {
  const [working, setWorking] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [feedbackError, setFeedbackError] = useState(false);

  const showFeedback = (message: string, isError = false) => {
    setFeedback(message);
    setFeedbackError(isError);
  };

  const executar = async (tarefa: () => Promise<void>, execucao: Execucao) => {
    setWorking(true);
    showFeedback("");
    try {
      await tarefa();
    } catch (erro) {
      execucao.aoFalhar?.();
      showFeedback(erro instanceof Error ? erro.message : execucao.erroPadrao, true);
    } finally {
      execucao.aoTerminar?.();
      setWorking(false);
    }
  };

  return { working, feedback, feedbackError, showFeedback, executar };
}

function criarEnvio(
  campos: CamposDoCadastro,
  { showFeedback, executar }: ReturnType<typeof useRetorno>,
  onAdd: (input: RegistrationCreateInput) => Promise<unknown>,
) {
  const { setCep, setExternalReference, consentConfirmed, setConsentConfirmed, resolvedCep, setResolvedCep } = campos;
  return async (event: FormEvent) => {
    event.preventDefault();
    if (!resolvedCep) {
      showFeedback("Localize e confirme o CEP antes de salvar.", true);
      return;
    }
    if (!consentConfirmed) {
      showFeedback("Confirme que o consentimento foi registrado.", true);
      return;
    }
    await executar(async () => {
      await onAdd(montarCadastro(resolvedCep, campos));
      setCep("");
      setExternalReference("");
      setResolvedCep(null);
      setConsentConfirmed(false);
      showFeedback("Cadastro salvo sem CEP completo nem identificadores pessoais no mapa.");
    }, { erroPadrao: "Não foi possível salvar." });
  };
}

export function useFormularioDeCadastro({
  model,
  state,
  municipalityById,
  onAdd,
  onImport,
}: {
  model: RegistrationModel;
  state: RegistrationState;
  municipalityById: Record<string, MunicipalityProfile>;
  onAdd: (input: RegistrationCreateInput) => Promise<unknown>;
  onImport: (inputs: RegistrationCreateInput[]) => Promise<number>;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const campos = useCamposDoCadastro();
  const retorno = useRetorno();
  const { working, feedback, feedbackError, showFeedback, executar } = retorno;
  const { cep, setResolvedCep } = campos;

  const handleCepLookup = () =>
    executar(async () => {
      const resolvido = await resolverCep(cep, municipalityById);
      setResolvedCep(resolvido);
      showFeedback(
        resolvido.latitude !== null
          ? "CEP localizado. A coordenada será arredondada antes de salvar."
          : "CEP localizado por bairro e município; coordenada individual não será salva.",
      );
    }, { erroPadrao: "Não foi possível localizar o CEP.", aoFalhar: () => setResolvedCep(null) });

  const handleSubmit = criarEnvio(campos, retorno, onAdd);

  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    await executar(async () => {
      const imported = await onImport(prepararImportacao(await file.text(), municipalityById));
      showFeedback(`${formatInteger(imported)} cadastros importados com sucesso.`);
    }, {
      erroPadrao: "Não foi possível importar o CSV.",
      aoTerminar: () => {
        if (fileInputRef.current) fileInputRef.current.value = "";
      },
    });
  };

  const handleExport = () => showFeedback(baixarAgregado(model, state));
  const handleTemplate = () => showFeedback(baixarModelo());

  return {
    fileInputRef, ...campos,
    working, feedback, feedbackError,
    showFeedback, handleCepLookup, handleSubmit, handleImport, handleExport, handleTemplate,
  };
}
