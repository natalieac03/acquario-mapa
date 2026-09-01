import { useCallback, useEffect, useState } from "react";
import { ROTA_RANKING, rotaDoPerfil, slugDaRota } from "../utils/emendasPerfil";

/**
 * Rota dinâmica `/emendas/parlamentar/{slug}`, sem biblioteca de roteamento.
 *
 * O app é uma tela só (o mapa) com janelas por cima; a única URL que precisa
 * existir é a do perfil de um parlamentar, porque é a que se copia e se
 * manda para alguém. O estado é o slug lido do `pathname`; `pushState`
 * grava, `popstate` lê de volta.
 */
export function useRotaEmendas() {
  const [slug, setSlug] = useState<string | null>(() =>
    typeof window === "undefined" ? null : slugDaRota(window.location.pathname),
  );

  useEffect(() => {
    const aoNavegar = () => setSlug(slugDaRota(window.location.pathname));
    window.addEventListener("popstate", aoNavegar);
    return () => window.removeEventListener("popstate", aoNavegar);
  }, []);

  const abrirPerfil = useCallback((destino: string) => {
    const rota = rotaDoPerfil(destino);
    if (window.location.pathname !== rota) {
      window.history.pushState({ perfil: destino }, "", rota);
    }
    setSlug(destino);
  }, []);

  const voltarAoRanking = useCallback(() => {
    if (slugDaRota(window.location.pathname) !== null) {
      window.history.pushState({}, "", ROTA_RANKING);
    }
    setSlug(null);
  }, []);

  /** Sai da área de emendas inteira (fecha a janela): URL volta à raiz. */
  const sairDasEmendas = useCallback(() => {
    if (window.location.pathname !== "/") {
      window.history.pushState({}, "", "/");
    }
    setSlug(null);
  }, []);

  return { slug, abrirPerfil, voltarAoRanking, sairDasEmendas };
}

/** A janela de emendas deve nascer aberta? (URL de perfil ou `/emendas`.) */
export function rotaPedeEmendas(pathname: string): boolean {
  return pathname === ROTA_RANKING || slugDaRota(pathname) !== null;
}
