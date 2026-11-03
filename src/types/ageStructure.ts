/**
 * Estrutura etária por município (Censo 2022, faixas a partir de 16 anos).
 * status "pendente" enquanto o ETL do Censo não publica o arquivo completo.
 */
export type AgeStructureBands = {
  a16to17: number;
  a18to24: number;
  a25to39: number;
  a40to59: number;
  a60plus: number;
};

export type MunicipalityAgeStructure = {
  populationTotal: number;
  population16Plus: number;
  bands: AgeStructureBands;
};

export type AgeStructureMetadata = {
  schemaVersion: number;
  referenceYear: number;
  municipalityCount: number;
  status?: string;
};

export type AgeStructureDataset = {
  metadata: AgeStructureMetadata;
  municipalities: Record<string, MunicipalityAgeStructure>;
};
