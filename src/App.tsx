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
 * - O cabeçalho é escuro porque a logo ACQR é branca; a gaveta (☰) reúne as áreas
 *   que não cabem na fileira de abas do painel.
 */
import { APIProvider, Map } from "@vis.gl/react-google-maps";
import { LoaderCircle } from "lucide-react";
import logoAcqr from "./assets/acqr-logo.png";
import { CANDIDATA } from "./config/campanha.ts";
import { Suspense, lazy, useState } from "react";
import { useAuth } from "./auth/context";
import { LoginScreen } from "./components/auth/LoginScreen";
import { UserMenu } from "./components/auth/UserMenu";
import { GavetaDeAreas } from "./components/cabecalho/GavetaDeAreas";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { AVISO_DEMO, AVISO_DEMO_DETALHE, PUBLIC_DEMO } from "./config/publicDemo";
import { CENTRO_DO_ESTADO, LIMITES_DO_ESTADO } from "./config/map";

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
            <GavetaDeAreas
              onAbrirEstatisticas={() => setEstatisticasAbertas(true)}
              onAbrirOportunidades={() => setOportunidadesAbertas(true)}
              onAbrirEmendas={() => setEmendasAbertas(true)}
            />
            <div className="header-marca">
              <img
                className="header-marca__logo"
                src={logoAcqr}
                alt="ACQR"
                width={2000}
                height={622}
                decoding="async"
              />
              <span className="header-marca__descritor">Inteligência territorial</span>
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
            fullscreenControl={false}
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
