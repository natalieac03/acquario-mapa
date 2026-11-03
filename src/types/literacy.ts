/**
 * Alfabetização 15+ por município (Censo 2022, tabela 9542): alfabetizadas,
 * população 15+ (denominador) e taxa em % (0–100, 1 casa decimal). status
 * "pendente" enquanto o ETL do Censo não publica o arquivo completo.
 */
export type MunicipalityLiteracy = {
  literate15Plus: number;
  population15Plus: number;
  literacyRate: number;
};

export type LiteracyMetadata = {
  schemaVersion: number;
  referenceYear?: number;
  municipalityCount: number;
  status?: string;
};

export type LiteracyDataset = {
  metadata: LiteracyMetadata;
  municipalities: Record<string, MunicipalityLiteracy>;
};
