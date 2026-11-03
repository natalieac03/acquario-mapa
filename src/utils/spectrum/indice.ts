/**
 * Índice das notas partidárias (escala 0-10) por onda de pesquisa.
 * - aliasToCode: alias normalizado (sem acento, só A-Z0-9) -> código canônico; alias
 *   que aponta para dois partidos é erro.
 * - scores: chave `${code}|${wave}` -> nota resolvida; nota fora de 0-10 é erro.
 * - A onda de um ano vem do mapa configurado ou, sem ele, da onda mais recente até o ano.
 */
import type { PartySpectrumRegistry, PartySpectrumWave, ResolvedPartyScore, SpectrumBlock } from "../../types/spectrum";

export function normalizePartyCode(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase();
}

export type PartySpectrumIndex = {
  registry: PartySpectrumRegistry;
  aliasToCode: Map<string, string>;
  scores: Map<string, ResolvedPartyScore>;
  waves: Map<number, PartySpectrumWave>;
};

export function classifySpectrumBlock(
  score: number,
  registry: PartySpectrumRegistry,
): SpectrumBlock {
  const { leftMaximum, rightMinimum } = registry.metadata.blockThresholds;
  if (score <= leftMaximum) return "left";
  if (score >= rightMinimum) return "right";
  return "center";
}

export function buildPartySpectrumIndex(
  registry: PartySpectrumRegistry,
): PartySpectrumIndex {
  const aliasToCode = new Map<string, string>();
  const scores = new Map<string, ResolvedPartyScore>();
  for (const party of registry.parties) {
    const aliases = new Set([party.code, ...party.aliases]);
    for (const alias of aliases) {
      const normalized = normalizePartyCode(alias);
      if (!normalized) continue;
      const existing = aliasToCode.get(normalized);
      if (existing && existing !== party.code) {
        throw new Error(
          `Alias de partido ambíguo: "${alias}" aponta para ${existing} e ${party.code}.`,
        );
      }
      aliasToCode.set(normalized, party.code);
    }
    for (const [wave, score] of Object.entries(party.scores)) {
      if (score === null || score === undefined) continue;
      if (!Number.isFinite(score) || score < 0 || score > 10) {
        throw new Error(
          `Nota fora da escala 0-10 para ${party.code} na onda ${wave}: ${String(score)}.`,
        );
      }
      scores.set(`${party.code}|${wave}`, {
        code: party.code,
        name: party.name,
        score,
        block: classifySpectrumBlock(score, registry),
        derived: Boolean(party.derivedFrom?.[wave]),
      });
    }
  }
  const waves = new Map(registry.metadata.waves.map((wave) => [wave.year, wave]));
  return { registry, aliasToCode, scores, waves };
}

export function resolveWaveYear(
  registry: PartySpectrumRegistry,
  electionYear: number,
) {
  const configured = registry.metadata.waveByElectionYear[String(electionYear)];
  if (typeof configured === "number") return configured;
  const years = registry.metadata.waves
    .map((wave) => wave.year)
    .filter((year) => year <= electionYear)
    .sort((a, b) => b - a);
  return years[0] ?? registry.metadata.waves[0].year;
}

export function resolvePartyScore(
  index: PartySpectrumIndex,
  party: string,
  waveYear: number,
): ResolvedPartyScore | null {
  const code = index.aliasToCode.get(normalizePartyCode(party));
  if (!code) return null;
  return index.scores.get(`${code}|${waveYear}`) ?? null;
}
