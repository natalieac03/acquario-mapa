import type { SidebarTab } from "../types/workspace";

/**
 * Canal mínimo entre o cabeçalho e o painel lateral: pub/sub de UM evento
 * tipado. O menu mora no App e as abas moram no painel, carregado sob demanda
 * com o mapa (React.lazy). Só eventos de interface entram aqui; dados têm seus
 * hooks.
 */

/**
 * Como o destino deve aparecer.
 *
 * `expandir` existe porque o MESMO pedido tem duas origens com expectativas
 * opostas. Vindo da gaveta de áreas, a aba é um DESTINO — a pessoa escolheu ir
 * para Histórico ou Desastres e espera a página inteira, como já acontece com
 * Estatísticas, Oportunidades e Emendas, que abrem em janela. Vindo de um
 * clique no mapa, a mesma aba é uma LEITURA do que se acabou de clicar: cobrir
 * o mapa ali seria esconder justamente o que motivou o clique.
 */
export type ModoDeAbertura = { expandir?: boolean };

type PedidoDeAba = { aba: SidebarTab; modo: ModoDeAbertura };

type AssinanteAbrirAba = (aba: SidebarTab, modo: ModoDeAbertura) => void;

const assinantes = new Set<AssinanteAbrirAba>();

/** Pedido pendente feito antes de o painel montar (mapa ainda carregando). */
let pendente: PedidoDeAba | null = null;

export function pedirAbrirAba(aba: SidebarTab, modo: ModoDeAbertura = {}): void {
  if (assinantes.size === 0) {
    // Painel ainda não montou: guarda o último pedido para entregar na
    // assinatura, senão clicar no menu durante o carregamento cai no vazio.
    pendente = { aba, modo };
    return;
  }
  for (const assinante of assinantes) assinante(aba, modo);
}

export function assinarAbrirAba(assinante: AssinanteAbrirAba): () => void {
  assinantes.add(assinante);
  if (pendente !== null) {
    const pedido = pendente;
    pendente = null;
    assinante(pedido.aba, pedido.modo);
  }
  return () => {
    assinantes.delete(assinante);
  };
}


// ---------------------------------------------------------------------------
// Janelas do ☰ (Estatísticas, Oportunidades) abertas de fora do cabeçalho.
// Mesmo padrão do pedido de aba: a aba de Oportunidades tem um link "método"
// que abre a janela — sem o bus, a aba precisaria de uma prop atravessando
// App -> mapa -> painel -> aba só para isso.
// ---------------------------------------------------------------------------

export type JanelaId = "oportunidades" | "estatisticas";

type AssinanteAbrirJanela = (janela: JanelaId) => void;

const assinantesJanela = new Set<AssinanteAbrirJanela>();

export function pedirAbrirJanela(janela: JanelaId): void {
  for (const assinante of assinantesJanela) assinante(janela);
}

export function assinarAbrirJanela(
  assinante: AssinanteAbrirJanela,
): () => void {
  assinantesJanela.add(assinante);
  return () => assinantesJanela.delete(assinante);
}


// ---------------------------------------------------------------------------
// Busca de emendas: a aba do painel abre a janela ☰ JÁ FILTRADA.
//
// Canal próprio, e não um `JanelaId` a mais, porque este pedido carrega
// carga: "abra a busca com o recorte que está na aba agora". Sem isso, quem
// está no modo "Por partido · PT" e clica em Buscar cairia numa busca do
// estado inteiro e teria de refazer o filtro na mão — que é exatamente o
// trabalho que o botão existe para poupar.
// ---------------------------------------------------------------------------

export type PedidoDeBuscaEmendas = {
  /** Nome do autor, quando a aba está num recorte por parlamentar. */
  parlamentar?: string | null;
  partido?: string | null;
  ibgeCode?: string | null;
  /** Piso da janela temporal escolhida na aba. */
  anoMin?: number;
};

type AssinanteBusca = (pedido: PedidoDeBuscaEmendas) => void;

const assinantesBusca = new Set<AssinanteBusca>();

/** Pedido feito antes de o assinante montar, entregue na assinatura. */
let buscaPendente: PedidoDeBuscaEmendas | null = null;

export function pedirBuscarEmendas(pedido: PedidoDeBuscaEmendas): void {
  if (assinantesBusca.size === 0) {
    buscaPendente = pedido;
    return;
  }
  for (const assinante of assinantesBusca) assinante(pedido);
}

export function assinarBuscarEmendas(assinante: AssinanteBusca): () => void {
  assinantesBusca.add(assinante);
  if (buscaPendente !== null) {
    const pedido = buscaPendente;
    buscaPendente = null;
    assinante(pedido);
  }
  return () => {
    assinantesBusca.delete(assinante);
  };
}


// ---------------------------------------------------------------------------
// Mapa de emendas de UM parlamentar: o perfil (janela ☰) pede que o mapa
// pinte os municípios daquele autor. Mesmo padrão dos demais canais.
// ---------------------------------------------------------------------------

export type PedidoDePintarMapa = {
  /** Nome do autor como o warehouse o grava (a API converte para slug). */
  parlamentar: string;
  /** Piso do período que estava no perfil. */
  anoMin?: number | null;
};

type AssinantePintarMapa = (pedido: PedidoDePintarMapa) => void;

const assinantesPintarMapa = new Set<AssinantePintarMapa>();
let pintarPendente: PedidoDePintarMapa | null = null;

export function pedirPintarMapaEmendas(pedido: PedidoDePintarMapa): void {
  if (assinantesPintarMapa.size === 0) {
    pintarPendente = pedido;
    return;
  }
  for (const assinante of assinantesPintarMapa) assinante(pedido);
}

export function assinarPintarMapaEmendas(
  assinante: AssinantePintarMapa,
): () => void {
  assinantesPintarMapa.add(assinante);
  if (pintarPendente !== null) {
    const pedido = pintarPendente;
    pintarPendente = null;
    assinante(pedido);
  }
  return () => {
    assinantesPintarMapa.delete(assinante);
  };
}
