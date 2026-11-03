/**
 * Contexto do agente: os mesmos conjuntos de dados e funções de junção que
 * alimentam o mapa, inclusive a validação de recorte de `buildTerritorialDataset`.
 *
 * - Votos por partido e trajetória da candidata (src/data/candidato/<slug>.json, o
 *   arquivo da aba dela) são opcionais: sem a trajetória o agente não responde nada
 *   sobre a votação dela. No modo "api" os cadastros chegam só como resumo agregado
 *   do servidor, sem registros individuais.
 * - `derivados` traz o que o mapa já calculou desses MESMOS conjuntos (dataset
 *   territorial, índice e pleitos do espectro, índice de eleitorado): o agente
 *   reaproveita; sem eles, calcula igual.
 * - O índice de eleitorado é o do ranking da aba da candidata e fica null enquanto
 *   o eleitorado for placeholder (a métrica por 1.000 eleitores some em vez de usar
 *   denominador inventado); `metadata.status` não está no tipo gerado, daí o cast.
 */
import type { AgeStructureDataset } from "../../types/ageStructure";
import type { ContextoAgente } from "../../types/agent";
import type { CandidateDataset } from "../../types/candidate/index.ts";
import type { ElectionDataset } from "../../types/elections";
import type { ElectorateDataset } from "../../types/electorate";
import type { LiteracyDataset } from "../../types/literacy";
import type { PollingPlacesDataset, PollingVotesDataset } from "../../types/pollingPlaces";
import type {
  CampaignRegistrationDataset,
  RegistrationApiSummary,
} from "../../types/registrations";
import type { SocioeconomicDataset } from "../../types/socioeconomic";
import type { PartySpectrumRegistry } from "../../types/spectrum";
import { buildElectorateIndex } from "../candidate.ts";
import { buildTerritorialDataset } from "../socioeconomic.ts";
import {
  buildPartySpectrumIndex,
  buildSpectrumContests,
  type PartyVotesDataset,
} from "../spectrum/index.ts";

export type EntradaContextoAgente = {
  eleitorado: ElectorateDataset;
  socioeconomico: SocioeconomicDataset;
  estruturaEtaria: AgeStructureDataset;
  alfabetizacao: LiteracyDataset;
  eleicoes: ElectionDataset;
  registroPartidos: PartySpectrumRegistry;
  votosPorPartido?: PartyVotesDataset | null;
  trajetoriaCandidata?: CandidateDataset | null;
  cadastros?: CampaignRegistrationDataset | null;
  cadastrosResumo?: RegistrationApiSummary | null;
  carregarLocais?: (uf?: string) => Promise<PollingPlacesDataset | null>;
  carregarVotosPorLocal?: (
    idPleito: string,
  ) => Promise<PollingVotesDataset | null>;
  derivados?: DerivadosDoMapa;
};

export type DerivadosDoMapa = {
  territorial: ReturnType<typeof buildTerritorialDataset>;
  indicePartidos: ReturnType<typeof buildPartySpectrumIndex>;
  pleitos: ReturnType<typeof buildSpectrumContests>;
  indiceEleitorado: ReturnType<typeof buildElectorateIndex>;
};

function derivar(entrada: EntradaContextoAgente): DerivadosDoMapa {
  return {
    territorial: buildTerritorialDataset(
      entrada.eleitorado,
      entrada.socioeconomico,
      entrada.estruturaEtaria,
      entrada.alfabetizacao,
    ),
    indicePartidos: buildPartySpectrumIndex(entrada.registroPartidos),
    pleitos: buildSpectrumContests(
      entrada.eleicoes,
      entrada.votosPorPartido ?? null,
      entrada.registroPartidos,
    ),
    indiceEleitorado: buildElectorateIndex(entrada.eleitorado),
  };
}

function metadadosDosCadastros(cadastros: CampaignRegistrationDataset | null | undefined) {
  if (!cadastros) return null;
  return {
    modo: cadastros.metadata.mode,
    dataReferencia: cadastros.metadata.referenceDate,
    limiarPrivacidade: cadastros.metadata.privacyThreshold,
    aviso: cadastros.metadata.warning,
  };
}

export function criarContextoAgente(
  entrada: EntradaContextoAgente,
): ContextoAgente {
  const { territorial, indicePartidos, pleitos, indiceEleitorado } =
    entrada.derivados ?? derivar(entrada);
  return {
    municipios: Object.values(territorial.municipalities),
    eleitoradoEstadual: territorial.metadata.stateElectorate,
    anoEleitorado: territorial.metadata.year,
    fonteEleitorado: territorial.metadata.source,
    eleicoes: entrada.eleicoes,
    registroPartidos: entrada.registroPartidos,
    indicePartidos,
    pleitos,
    trajetoriaCandidata: entrada.trajetoriaCandidata ?? null,
    indiceEleitorado,
    cadastros: entrada.cadastros?.records ?? [],
    cadastrosResumo: entrada.cadastrosResumo ?? null,
    cadastrosMetadados: metadadosDosCadastros(entrada.cadastros),
    carregarLocais: entrada.carregarLocais,
    carregarVotosPorLocal: entrada.carregarVotosPorLocal,
  };
}
