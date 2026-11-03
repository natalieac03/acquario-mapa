/**
 * Motor da janela "Estatísticas": agregados de carreira e o cruzamento
 * voto × indicador municipal. Puro e sem React.
 *
 * Regras próprias daqui, além das herdadas (null nunca vira zero; percentual
 * só com denominador): votos de eleições DIFERENTES nunca se somam num total
 * único (o que atravessa pleitos é contagem ou comparação entre pares
 * comparáveis); a correlação municipal é leitura AGREGADA, então a interface
 * é obrigada a exibir o aviso da falácia ecológica junto.
 */
export { buildCareerBest, buildCareerOverview, buildMunicipalGrowth, createTrajectoryCsv, getMunicipalScope, getMunicipioDestaques, getTrajectoryCsvFilename, groupContests, isMunicipalContest, pctValidosNoEstado } from "./carreira.ts";
export { buildContestCards, type ContestCard } from "./cartoes.ts";
export { PEARSON_MIN_N, pearson } from "./correlacao.ts";
export { buildGrowthModel, createGrowthCsv, getGrowthCsvFilename } from "./crescimento.ts";
export { buildScatter, createScatterCsv, getScatterCsvFilename } from "./dispersao.ts";
export { STATS_INDICATORS, buildStatsProfiles, getStatsIndicator, hasSocioeconomicSnapshot, hasStatsElectorateField, type StatsElectorateField } from "./indicadores.ts";
