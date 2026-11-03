/**
 * Registros de cadastro: dia de referência, idade em dias, chave de bairro e clusters.
 * - O corte do dia de referência é o fim do dia LOCAL (sem sufixo de fuso): registro
 *   criado às 21h em Brasília ainda é do dia corrente; com "Z" o dia acabaria às 20:59.
 * - A referência efetiva é a mais recente entre a data do snapshot e o registro mais
 *   novo: registro criado depois do snapshot não pode ter idade negativa e sumir das
 *   contagens.
 */
import type { CampaignRegistration, RegistrationCluster } from "../../types/registrations";

function endOfReferenceDay(referenceDate: string) {
  const date = new Date(`${referenceDate}T23:59:59.999`);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

function endOfLocalDay(date: Date) {
  const copy = new Date(date);
  copy.setHours(23, 59, 59, 999);
  return copy;
}

export function resolveReferenceDay(
  referenceDate: string,
  records: CampaignRegistration[],
) {
  let reference = endOfReferenceDay(referenceDate);
  for (const record of records) {
    const createdAt = new Date(record.createdAt);
    if (Number.isNaN(createdAt.getTime())) continue;
    if (createdAt.getTime() > reference.getTime()) {
      reference = endOfLocalDay(createdAt);
    }
  }
  return reference;
}

export function ageInDays(createdAt: string, referenceDate: Date) {
  return Math.floor(
    (referenceDate.getTime() - new Date(createdAt).getTime()) / 86_400_000,
  );
}

export function normalizeNeighborhoodKey(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .trim()
    .replace(/\s+/g, " ");
}

function mostFrequentSpelling(values: string[]) {
  const counts = new Map<string, number>();
  let best = values[0];
  let bestCount = 0;
  for (const value of values) {
    const count = (counts.get(value) ?? 0) + 1;
    counts.set(value, count);
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

export function buildClusters(
  records: CampaignRegistration[],
  privacyThreshold: number,
) {
  const groups = new Map<string, CampaignRegistration[]>();
  for (const record of records) {
    if (record.latitude === null || record.longitude === null) continue;
    const key = [
      record.municipalityId,
      normalizeNeighborhoodKey(record.neighborhood),
      record.cepPrefix,
    ].join(":");
    const group = groups.get(key) ?? [];
    group.push(record);
    groups.set(key, group);
  }

  let suppressedClusterCount = 0;
  const clusters: RegistrationCluster[] = [];
  for (const [id, group] of groups) {
    if (group.length < privacyThreshold) {
      suppressedClusterCount += 1;
      continue;
    }
    const first = group[0];
    clusters.push({
      id,
      municipalityId: first.municipalityId,
      municipalityName: first.municipalityName,
      neighborhoodKey: normalizeNeighborhoodKey(first.neighborhood),
      neighborhood: mostFrequentSpelling(
        group.map((record) => record.neighborhood),
      ),
      cepPrefix: first.cepPrefix,
      latitude: Number(
        (
          group.reduce((sum, record) => sum + (record.latitude ?? 0), 0) /
          group.length
        ).toFixed(3),
      ),
      longitude: Number(
        (
          group.reduce((sum, record) => sum + (record.longitude ?? 0), 0) /
          group.length
        ).toFixed(3),
      ),
      count: group.length,
    });
  }
  return { clusters, suppressedClusterCount };
}
