/**
 * Entrada do agente de dados: os mesmos conjuntos que alimentam o mapa, sem
 * segunda fonte, para chat e tela nunca divergirem. Reaproveita os derivados
 * já calculados pelo mapa; os locais descem sob demanda, como no mapa.
 *
 * - Trajetória da candidata: o mesmo arquivo da aba dela e do cartão.
 * - Cadastros: o hook devolve campos soltos e o agente espera formato de
 *   snapshot. O limiar de privacidade vem daqui; o motor impõe o piso de 5 por
 *   cima, nunca abaixo. No modo "api" o agente recebe o resumo agregado do mapa
 *   (cadastrosResumo) e o modo real no metadado.
 * - Na demonstração pública o agente não recebe base de cadastros (vitrine só de
 *   dado oficial) e a tool responde que não há base.
 */
import { useMemo } from "react";
import { ESTADO } from "../../config/estado.ts";
import { PUBLIC_DEMO, cadastrosParaAgente } from "../../config/publicDemo";
import {
  ageStructureDataset,
  electorateDataset,
  literacyDataset,
  partyVotesDataset,
  socioeconomicDataset,
} from "../../data";

const carregarLocais = (uf?: string) =>
  import("../../utils/pollingData").then((m) => m.loadPollingPlaces(uf), () => null);
const carregarVotosPorLocal = (idPleito: string) =>
  import("../../utils/pollingData").then((m) => m.loadPollingVotes(idPleito), () => null);
import { useCadastros } from "./contextos";
import {
  candidateData,
  candidateElectorateIndex,
  electionData,
  electorateData,
  spectrumContests,
  spectrumIndex,
  spectrumRegistry,
} from "./dadosTerritoriais";

const DERIVADOS_DO_MAPA = {
  territorial: electorateData,
  indicePartidos: spectrumIndex,
  pleitos: spectrumContests,
  indiceEleitorado: candidateElectorateIndex,
};

export function useDadosDoAgente() {
  const { registrations } = useCadastros();
  return useMemo(
    () => ({
      eleitorado: electorateDataset,
      socioeconomico: socioeconomicDataset,
      estruturaEtaria: ageStructureDataset,
      alfabetizacao: literacyDataset,
      eleicoes: electionData,
      registroPartidos: spectrumRegistry,
      votosPorPartido: partyVotesDataset,
      trajetoriaCandidata: candidateData,
      cadastros: cadastrosParaAgente({
        metadata: {
          mode: registrations.mode,
          state: ESTADO.uf,
          referenceDate: registrations.referenceDate,
          privacyThreshold: registrations.privacyThreshold,
          recordCount: registrations.records.length,
          municipalityCount: new Set(
            registrations.records.map((registro) => registro.municipalityId),
          ).size,
          generatedAt: registrations.referenceDate,
          warning: "Recorte agregado; nunca expõe cadastro individual.",
        },
        records: registrations.records,
      }, PUBLIC_DEMO),
      cadastrosResumo: cadastrosParaAgente(registrations.summary, PUBLIC_DEMO),
      carregarLocais,
      carregarVotosPorLocal,
      derivados: DERIVADOS_DO_MAPA,
    }),
    [
      registrations.mode,
      registrations.records,
      registrations.summary,
      registrations.referenceDate,
      registrations.privacyThreshold,
    ],
  );
}
