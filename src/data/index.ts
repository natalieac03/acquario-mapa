/**
 * ÚNICO ponto do app que importa os snapshots de src/data. Cada arquivo passa
 * pelo seu validador (parsers.ts) na carga: dado real é conferido registro a
 * registro contra o tipo do domínio, placeholder vira conjunto vazio e arquivo
 * quebrado falha alto com o campo que quebrou. Componentes importam DAQUI, já
 * tipados, nunca o JSON com `as unknown as`. A camada de locais (polling/) fica
 * fora: é carregada sob demanda em pollingData.ts, com parser próprio.
 */
import ageStructureJson from "./age-structure.json";
import registrationDemoJson from "./campaign-registrations-demo.json";
import candidateJson from "./candidato/candidata-principal.json";
import electionHistoryJson from "./election-history.json";
import electorateJson from "./electorate.json";
import literacyJson from "./literacy.json";
import partySpectrumJson from "./party-spectrum.json";
import partyVotesJson from "./party-votes.json";
import socioeconomicJson from "./socioeconomic.json";
import {
  parseAgeStructureDataset,
  parseCampaignRegistrationDataset,
  parseCandidateDataset,
  parseElectionDataset,
  parseElectorateDataset,
  parseLiteracyDataset,
  parsePartySpectrumRegistry,
  parsePartyVotesDataset,
  parseSocioeconomicDataset,
} from "./parsers.ts";

export const electorateDataset = parseElectorateDataset(electorateJson);
export const socioeconomicDataset = parseSocioeconomicDataset(socioeconomicJson);
export const ageStructureDataset = parseAgeStructureDataset(ageStructureJson);
export const literacyDataset = parseLiteracyDataset(literacyJson);
export const electionDataset = parseElectionDataset(electionHistoryJson);
export const partySpectrumRegistry = parsePartySpectrumRegistry(partySpectrumJson);
export const partyVotesDataset = parsePartyVotesDataset(partyVotesJson);
export const candidateDataset = parseCandidateDataset(candidateJson);
export const registrationDemoDataset = parseCampaignRegistrationDataset(registrationDemoJson);
