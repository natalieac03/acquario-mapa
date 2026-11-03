/**
 * Casca do app: valida a sessão (LoginScreen enquanto não autenticado), monta o
 * mapa do Google restrito ao estado e as janelas que cobrem o app inteiro.
 *
 * - Camada territorial e janelas (Estatísticas, Oportunidades, Emendas) são lazy:
 *   a camada arrasta mais de 1,4 MB de JSON e monta o dataset no módulo; as
 *   janelas importam os snapshots da candidata e do eleitorado, Oportunidades
 *   ainda os motores de similaridade, clusterização e validação cruzada, e
 *   Emendas só fala com a API do Transferegov. Nada disso entra no bundle da
 *   tela de login; cada Suspense fica dentro de um ErrorBoundary.
 * - O estado das janelas mora aqui porque elas cobrem o app inteiro; as abas
 *   do painel vão pelo uiBus, que segura o pedido até o painel (lazy) montar.
 * - HeaderMenu reúne as áreas que não cabem na fileira de abas do painel.
 */
import { APIProvider, Map } from "@vis.gl/react-google-maps";
import { BarChart3, CloudLightning, Compass, History, Landmark, LoaderCircle, Menu } from "lucide-react";
import { CANDIDATA } from "./config/campanha.ts";
import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { useAuth } from "./auth/context";
import { LoginScreen } from "./components/auth/LoginScreen";
import { UserMenu } from "./components/auth/UserMenu";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { AVISO_DEMO, AVISO_DEMO_DETALHE, PUBLIC_DEMO } from "./config/publicDemo";
import { CENTRO_DO_ESTADO, LIMITES_DO_ESTADO } from "./config/map";
import { pedirAbrirAba } from "./utils/uiBus";

const MunicipalityLayer = lazy(() =>
  import("./components/MunicipalityLayer").then((module) => ({
    default: module.MunicipalityLayer,
  })),
);

const StatsWindow = lazy(() =>
  import("./components/stats/StatsWindow").then((module) => ({
    default: module.StatsWindow,
  })),
);

const OpportunitiesWindow = lazy(() =>
  import("./components/opportunities/OpportunitiesWindow").then((module) => ({
    default: module.OpportunitiesWindow,
  })),
);

const EmendasWindow = lazy(() =>
  import("./components/emendas/EmendasWindow").then((module) => ({
    default: module.EmendasWindow,
  })),
);

export default function App() {
  const auth = useAuth();
  const [estatisticasAbertas, setEstatisticasAbertas] = useState(false);
  const [oportunidadesAbertas, setOportunidadesAbertas] = useState(false);
  const [emendasAbertas, setEmendasAbertas] = useState(false);
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  const mapId = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID";

  if (auth.status === "loading") {
    return (
      <div className="auth-loading" role="status" aria-live="polite">
        <span className="auth-loading-mark">{CANDIDATA.nomeAba}</span>
        <span>Validando acesso…</span>
      </div>
    );
  }

  if (auth.status !== "authenticated") return <LoginScreen />;

  if (!apiKey) {
    return (
      <div className="error-screen">
        Chave do Google Maps não encontrada no .env.local
      </div>
    );
  }

  return (
    <APIProvider apiKey={apiKey} language="pt-BR" region="BR">
      <div className="app">
        <header className="header">
          <div className="header-left">
            <HeaderMenu
              onAbrirEstatisticas={() => setEstatisticasAbertas(true)}
              onAbrirOportunidades={() => setOportunidadesAbertas(true)}
              onAbrirEmendas={() => setEmendasAbertas(true)}
            />
            <div>
              <strong>{CANDIDATA.nomeAba}</strong>
              <span>Inteligência territorial</span>
            </div>
          </div>

          <div className="header-actions">
            {PUBLIC_DEMO && (
              <div className="public-demo-badge" role="note" title={AVISO_DEMO_DETALHE}>
                {AVISO_DEMO}
              </div>
            )}
            <UserMenu />
          </div>
        </header>

        <main className="map-container">
          <Map
            defaultCenter={CENTRO_DO_ESTADO}
            defaultZoom={6}
            gestureHandling="greedy"
            clickableIcons={false}
            mapTypeControl={false}
            streetViewControl={false}
            fullscreenControl={true}
            mapId={mapId}
            restriction={{
              latLngBounds: LIMITES_DO_ESTADO,
              strictBounds: false,
            }}
            style={{
              width: "100%",
              height: "100%",
            }}
          />
          <ErrorBoundary oQue="o mapa">
            <Suspense
              fallback={
                <div className="map-message" role="status" aria-live="polite">
                  <LoaderCircle className="spin" size={18} />
                  Carregando indicadores territoriais…
                </div>
              }
            >
              <MunicipalityLayer />
            </Suspense>
          </ErrorBoundary>
        </main>

        {estatisticasAbertas && (
          <ErrorBoundary oQue="as estatísticas" janela onFechar={() => setEstatisticasAbertas(false)}>
            <Suspense
              fallback={
                <div
                  className="stats-window stats-window--loading"
                  role="status"
                  aria-live="polite"
                >
                  <LoaderCircle className="spin" size={18} />
                  Carregando estatísticas…
                </div>
              }
            >
              <StatsWindow onClose={() => setEstatisticasAbertas(false)} />
            </Suspense>
          </ErrorBoundary>
        )}

        {emendasAbertas && (
          <ErrorBoundary oQue="as emendas" janela onFechar={() => setEmendasAbertas(false)}>
            <Suspense
              fallback={
                <div
                  className="stats-window stats-window--loading"
                  role="status"
                  aria-live="polite"
                >
                  <LoaderCircle className="spin" size={18} />
                  Carregando emendas…
                </div>
              }
            >
              <EmendasWindow onClose={() => setEmendasAbertas(false)} />
            </Suspense>
          </ErrorBoundary>
        )}

        {oportunidadesAbertas && (
          <ErrorBoundary
            oQue="as oportunidades"
            janela
            onFechar={() => setOportunidadesAbertas(false)}
          >
            <Suspense
              fallback={
                <div
                  className="stats-window stats-window--loading"
                  role="status"
                  aria-live="polite"
                >
                  <LoaderCircle className="spin" size={18} />
                  Carregando oportunidades…
                </div>
              }
            >
              <OpportunitiesWindow
                onClose={() => setOportunidadesAbertas(false)}
              />
            </Suspense>
          </ErrorBoundary>
        )}
      </div>
    </APIProvider>
  );
}

function HeaderMenu({
  onAbrirEstatisticas,
  onAbrirOportunidades,
  onAbrirEmendas,
}: {
  onAbrirEstatisticas: () => void;
  onAbrirOportunidades: () => void;
  onAbrirEmendas: () => void;
}) {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!aberto) return;
    const aoClicarFora = (evento: MouseEvent) => {
      if (!raiz.current?.contains(evento.target as Node)) setAberto(false);
    };
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setAberto(false);
    };
    document.addEventListener("mousedown", aoClicarFora);
    document.addEventListener("keydown", aoTeclar);
    return () => {
      document.removeEventListener("mousedown", aoClicarFora);
      document.removeEventListener("keydown", aoTeclar);
    };
  }, [aberto]);

  return (
    <div className="header-menu" ref={raiz}>
      <button
        type="button"
        className="header-menu__trigger"
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-controls="menu-do-cabecalho"
        title="Mais áreas"
        onClick={() => setAberto((atual) => !atual)}
      >
        <Menu size={18} aria-hidden />
        <span className="sr-only">Abrir menu</span>
      </button>

      {aberto && (
        <div
          className="header-menu__list"
          id="menu-do-cabecalho"
          role="menu"
          aria-label="Mais áreas"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setAberto(false);
              pedirAbrirAba("history");
            }}
          >
            <History size={15} aria-hidden />
            <span>Histórico e salvos</span>
            <small>municípios visitados e favoritos</small>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setAberto(false);
              onAbrirEstatisticas();
            }}
          >
            <BarChart3 size={15} aria-hidden />
            <span>Estatísticas</span>
            <small>campanhas de {CANDIDATA.nomeCompleto}</small>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setAberto(false);
              onAbrirOportunidades();
            }}
          >
            <Compass size={15} aria-hidden />
            <span>Oportunidades</span>
            <small>onde investir, por tipo de território</small>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setAberto(false);
              onAbrirEmendas();
            }}
          >
            <Landmark size={15} aria-hidden />
            <span>Emendas</span>
            <small>recursos federais por município e partido</small>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setAberto(false);
              pedirAbrirAba("desastres");
            }}
          >
            <CloudLightning size={15} aria-hidden />
            <span>Desastres</span>
            <small>eventos, impactos e recorrência municipal</small>
          </button>
        </div>
      )}
    </div>
  );
}
