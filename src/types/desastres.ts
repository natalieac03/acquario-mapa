export type DesastresMetric = "quantidade_registros" | "quantidade_protocolos_distintos" |
  "quantidade_reconhecida" | "afetados" | "total_deslocados" | "mortos" |
  "danos_materiais" | "prejuizo_total_fonte";

export type DesastresFilters = { ano: number | null; mes: number | null; municipio: string | null;
  tipologia: string | null; grupo: string | null; status: "Registro" | "Reconhecido" | null;
  is_reconhecido: boolean | null; is_desastre_natural: boolean | null };
export type DesastresResumo = Record<string, number | string | null> & {
  quantidade_registros: number; quantidade_protocolos_distintos: number;
  municipios_com_registro: number; prejuizo_total_fonte: string | null;
};
export type DesastresMunicipio = { municipio_ibge_codigo: string; municipio_nome: string;
  valor: number | string | null; quantidade_registros: number; [key: string]: number | string | null };
export type DesastresSerieItem = { ano: number; mes?: number; quantidade_registros: number;
  afetados: number | null; prejuizo_total_fonte: string | null };
export type DesastresDistribuicao = { tipologia_codigo?: string; tipologia_descricao?: string;
  grupo_desastre?: string; quantidade_registros: number; quantidade_protocolos_distintos: number };
export type DesastresEvento = { protocolo_s2id: string; municipio_ibge_codigo: string;
  municipio_nome: string; data_evento: string | null; status: string; tipologia_descricao: string;
  is_desastre_natural: boolean; prejuizo_total_fonte: string | null };
export type Pagina<T> = { items: T[]; total: number; offset: number; limit: number };
