/**
 * Estilo de um polígono municipal, isolado do Google Maps de propósito.
 * `map.data.setStyle` reavalia o callback para TODOS os municípios a cada chamada,
 * então aqui fica só o que depende da camada: cor da faixa (ou de ausência de dado),
 * faixa em foco (entre as ativas do recorte) e marcação da seleção territorial; hover e
 * seleção pintam uma única feature com `overrideStyle`.
 * A seleção territorial aparece só na borda; o preenchimento a ignora.
 */
export type MunicipalityStyleInputs = {
  dataColor: string;
  isFocused: boolean;
  isInTerritorialSelection: boolean;
};

export type MunicipalityStyleFlags = {
  isSelected: boolean;
  isHovered: boolean;
};

export type MunicipalityStyle = {
  clickable: boolean;
  fillColor: string;
  fillOpacity: number;
  strokeColor: string;
  strokeOpacity: number;
  strokeWeight: number;
  zIndex: number;
};

export const BASE_MUNICIPALITY_STYLE_FLAGS: MunicipalityStyleFlags = {
  isSelected: false,
  isHovered: false,
};

type Destaque = MunicipalityStyleFlags & Pick<MunicipalityStyleInputs, "isFocused" | "isInTerritorialSelection">;

function opacidadeDoPreenchimento({ isSelected, isHovered, isFocused }: Destaque) {
  if (isSelected) return 0.96;
  if (isHovered) return isFocused ? 0.9 : 0.28;
  return isFocused ? 0.73 : 0.08;
}

function corDaBorda({ isSelected, isInTerritorialSelection, isHovered, isFocused }: Destaque) {
  if (isSelected) return "#ffffff";
  if (isInTerritorialSelection) return "#f2c66d";
  if (isHovered) return "#ffd7d4";
  return isFocused ? "#4f1717" : "#52605e";
}

function larguraDaBorda({ isSelected, isInTerritorialSelection, isHovered }: Destaque) {
  if (isSelected) return 3;
  if (isInTerritorialSelection) return 2.4;
  return isHovered ? 2 : 0.7;
}

function camada({ isSelected, isInTerritorialSelection, isHovered }: Destaque) {
  if (isSelected) return 4;
  if (isInTerritorialSelection) return 3;
  return isHovered ? 2 : 1;
}

export function buildMunicipalityStyle(
  inputs: MunicipalityStyleInputs,
  flags: MunicipalityStyleFlags,
): MunicipalityStyle {
  const { dataColor, isFocused, isInTerritorialSelection } = inputs;
  const destaque: Destaque = { ...flags, isFocused, isInTerritorialSelection };
  return {
    clickable: true,
    fillColor: dataColor,
    fillOpacity: opacidadeDoPreenchimento(destaque),
    strokeColor: corDaBorda(destaque),
    strokeOpacity:
      flags.isSelected || isInTerritorialSelection ? 1 : isFocused ? 0.86 : 0.32,
    strokeWeight: larguraDaBorda(destaque),
    zIndex: camada(destaque),
  };
}
