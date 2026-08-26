import type { OpportunityTypeId } from "../utils/opportunityTypes";

/**
 * Cores dos sete tipos de território no mapa de Oportunidades.
 *
 * Paleta CATEGÓRICA, não rampa: os tipos não têm ordem de grandeza entre si —
 * "recuperação" não é mais nem menos que "expansão", é outra pergunta. Uma
 * rampa sugeriria hierarquia que a classificação não afirma.
 *
 * A escolha dos matizes carrega a semântica da leitura de campanha:
 * - verdes = onde a candidatura JÁ é forte (consolidação, força pessoal);
 * - azuis = onde há espaço a ocupar (expansão, nova fronteira);
 * - quentes = onde algo pede atenção (recuperação, afinidade não convertida,
 *   mobilização).
 * Vizinhos de matiz nunca são vizinhos de leitura, para daltonismo parcial
 * não juntar categorias de significados opostos.
 */
export const CORES_OPORTUNIDADES: Record<OpportunityTypeId, string> = {
  consolidacao: "#1F4D3D", // verde-escuro — a base
  forcaPessoal: "#0F766E", // teal — força própria
  expansao: "#2563EB", // azul-real — espaço com escala
  novaFronteira: "#7C3AED", // violeta — perfil compatível, votação baixa
  recuperacao: "#D97706", // âmbar — já foi melhor
  afinidadeNaoConvertida: "#DB2777", // rosa-escuro — o partido vai, ela não
  mobilizacao: "#DC2626", // vermelho — comparecimento abaixo
};

/** Município classificado em nenhum tipo (ou fora do mínimo de votos). */
export const COR_SEM_CLASSIFICACAO = "#CFC7C0";
