/**
 * Comum da janela Oportunidades: classes do CSS module, a vista do painel da
 * direita, "—" no lugar de "Dado indisponível" repetido, razões do motor com
 * maiúscula inicial (no motor são fragmentos de frase; mudar lá afetaria a
 * frase longa da exportação) e índice por código IBGE que guarda a primeira
 * ocorrência, como `find`.
 */
import { ageStructureDataset, candidateDataset, electorateDataset, literacyDataset, socioeconomicDataset } from "../../data";
import { TIPOS, type OpportunityTypeId } from "../../utils/opportunityTypes.ts";
import estilos from "./OpportunitiesWindow.module.css";
import { classesDoModulo } from "../../utils/classes";

export const classe = classesDoModulo(estilos);

export const candidato = candidateDataset;
export const socioeconomic = socioeconomicDataset;
export const ageStructure = ageStructureDataset;
export const literacy = literacyDataset;
export const electorate = electorateDataset;

export function pendente(dataset: { metadata?: { status?: string } } | null): boolean {
  return !dataset || dataset.metadata?.status === "pendente";
}

export const DADOS_PENDENTES =
  pendente(candidato) ||
  pendente(socioeconomic as never) ||
  pendente(electorate as never) ||
  (candidato.contests?.length ?? 0) === 0;

export type Vista = { tipo: OpportunityTypeId } | "gate" | "metodo";

export const TIPOS_ORDENADOS = Object.keys(TIPOS) as OpportunityTypeId[];

export const SEM_DADO = "—";

export function comoFrase(texto: string): string {
  if (texto.length === 0) return texto;
  return texto[0].toUpperCase() + texto.slice(1);
}

export function numero(valor: number | null | undefined, casas: number): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return SEM_DADO;
  return valor.toFixed(casas).replace(".", ",");
}


export function primeiroPorIbge<T extends { ibgeCode: string }>(itens: readonly T[]): Map<string, T> {
  const indice = new Map<string, T>();
  for (const item of itens) {
    if (!indice.has(item.ibgeCode)) indice.set(item.ibgeCode, item);
  }
  return indice;
}
