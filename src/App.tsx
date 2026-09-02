import { APIProvider, Map } from "@vis.gl/react-google-maps";
import { BarChart3, CloudLightning, Compass, History, Landmark, LoaderCircle, Menu, X } from "lucide-react";
import { CANDIDATA } from "./config/campanha.ts";
/*
 * Logo do PRODUTO (ACQR), não da candidatura: não passa pelo campanha.conf e
 * não muda ao trocar de instalação. Importada como módulo para o Vite
 * versionar o arquivo com hash — caminho absoluto de máquina não existe
 * dentro da imagem Docker.
 *
 * O arquivo de origem chegou como "Logo.jpg", mas é PNG com canal alpha; a
 * extensão foi corrigida na cópia, porque é por ela que o bundler decide o
 * tratamento do asset.
 */
import logoAcqr from "./assets/acqr-logo.png";
import { Suspense, lazy, useEffect, useId, useRef, useState } from "react";
import { useAuth } from "./auth/context";
import { LoginScreen } from "./components/auth/LoginScreen";
import { UserMenu } from "./components/auth/UserMenu";
import { CENTRO_DO_ESTADO, LIMITES_DO_ESTADO } from "./config/map";
import {
  assinarAbrirJanela,
  assinarBuscarEmendas,
  pedirAbrirAba,
} from "./utils/uiBus";
import type { FiltrosBusca } from "./utils/emendasBusca";
import { rotaPedeEmendas, useRotaEmendas } from "./hooks/useRotaEmendas";

/**
 * Lazy: a camada territorial arrasta mais de 1,4 MB de JSON e monta o dataset
 * em escopo de módulo. Como import estático, isso era baixado já na tela de
 * login; agora vira chunk pedido só depois da sessão validada.
 */
const MunicipalityLayer = lazy(() =>
  import("./components/MunicipalityLayer").then((module) => ({
    default: module.MunicipalityLayer,
  })),
);

/** Overlay "Estatísticas", lazy pelo mesmo motivo: importa os snapshots da candidata e do eleitorado. */
const StatsWindow = lazy(() =>
  import("./components/stats/StatsWindow").then((module) => ({
    default: module.StatsWindow,
  })),
);

/**
 * Overlay "Oportunidades". Lazy com mais razão ainda que os anteriores: além
 * dos mesmos snapshots, esta janela arrasta os motores de similaridade,
 * clusterização e validação cruzada. Nada disso pode entrar no bundle da tela
 * de login.
 */
const OpportunitiesWindow = lazy(() =>
  import("./components/opportunities/OpportunitiesWindow").then((module) => ({
    default: module.OpportunitiesWindow,
  })),
);

/**
 * Overlay "Emendas". Lazy pelo mesmo motivo dos anteriores — e com uma razão
 * a mais: todo o conteúdo vem da API do Transferegov, então nada dele precisa
 * existir no bundle de quem nunca abre a aba.
 */
const EmendasWindow = lazy(() =>
  import("./components/emendas/EmendasWindow").then((module) => ({
    default: module.EmendasWindow,
  })),
);

export default function App() {
  const auth = useAuth();
  // Cobre o app inteiro, então o estado mora aqui (as abas do painel vão pelo uiBus).
  const [estatisticasAbertas, setEstatisticasAbertas] = useState(false);
  const [oportunidadesAbertas, setOportunidadesAbertas] = useState(false);

  // A aba de Oportunidades pede a janela de método por aqui.
  useEffect(
    () =>
      assinarAbrirJanela((janela) => {
        if (janela === "oportunidades") setOportunidadesAbertas(true);
      }),
    [],
  );
  // A URL `/emendas/parlamentar/{slug}` abre a janela de emendas já no perfil.
  const rotaEmendas = useRotaEmendas();
  const [emendasAbertas, setEmendasAbertas] = useState(() =>
    typeof window !== "undefined" && rotaPedeEmendas(window.location.pathname),
  );
  useEffect(() => {
    if (rotaEmendas.slug !== null) setEmendasAbertas(true);
  }, [rotaEmendas.slug]);

  /**
   * Filtro com que a janela de emendas deve nascer, quando o pedido vem do
   * botão "Buscar emendas" da aba. `null` = aberta pelo ☰, no panorama.
   *
   * Mora aqui e não no uiBus porque é ESTADO da janela, não evento: se ficasse
   * só no barramento, reabrir a janela depois de fechá-la a traria sem o
   * recorte, e o botão pareceria ter esquecido o que o usuário pediu.
   */
  const [buscaDeEmendas, setBuscaDeEmendas] = useState<
    Partial<FiltrosBusca> | undefined
  >(undefined);
  useEffect(
    () =>
      assinarBuscarEmendas((pedido) => {
        setBuscaDeEmendas({
          ...(pedido.anoMin !== undefined ? { anoMin: pedido.anoMin } : {}),
          parlamentar: pedido.parlamentar ?? null,
          partido: pedido.partido ?? null,
          ibgeCode: pedido.ibgeCode ?? null,
        });
        setEmendasAbertas(true);
      }),
    [],
  );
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
            {/*
              Áreas que não cabem na fileira de abas do painel.

              Desastres é pedido SEM `expandir`: virou janela de página inteira
              e se abre sozinha por cima. Pedir a expansão do painel junto
              deixaria o painel esticado ATRÁS da janela, esperando para
              reaparecer em tela cheia no momento em que ela fechasse.
            */}
            <HeaderMenu
              onAbrirEstatisticas={() => setEstatisticasAbertas(true)}
              onAbrirOportunidades={() => setOportunidadesAbertas(true)}
              onAbrirEmendas={() => {
                // Pelo ☰ a janela abre no panorama: sem isto, ela reabriria na
                // busca com o recorte de um clique anterior na aba.
                setBuscaDeEmendas(undefined);
                setEmendasAbertas(true);
              }}
              onAbrirDesastres={() => pedirAbrirAba("desastres")}
            />
            {/*
              A logo é branca com fundo transparente, então o header inteiro
              vive escuro — não é escolha estética, é condição de existência da
              marca. O alt é só "ACQR": o desenho É a palavra ACQR, e leitor de
              tela já anuncia que se trata de imagem; escrever "logotipo da"
              seria ruído. O descritor do produto vem no texto ao lado, que é
              texto de verdade e não depende do alt.
            */}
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
        </main>

        {estatisticasAbertas && (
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
        )}

        {emendasAbertas && (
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
            <EmendasWindow
              onClose={() => {
                rotaEmendas.sairDasEmendas();
                setEmendasAbertas(false);
              }}
              buscaInicial={buscaDeEmendas}
              rota={rotaEmendas}
              abrirEmParlamentares={rotaPedeEmendas(window.location.pathname)}
            />
          </Suspense>
        )}

        {oportunidadesAbertas && (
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
        )}
      </div>
    </APIProvider>
  );
}

/**
 * Gaveta lateral das áreas que não cabem na fileira de abas do painel.
 *
 * Era um balão flutuante (`role="menu"`) ancorado no ☰. Virou gaveta de altura
 * total porque os cinco itens são DESTINOS — abrem janela ou aba —, e não
 * comandos de um menu de aplicação; `dialog` é a semântica honesta, e traz
 * junto o que um destino exige: foco preso, Escape, e devolução do foco.
 *
 * SOBREPÕE o mapa, não empurra. Empurrar mudaria a largura de `.map-container`,
 * e o Google Maps refaz a projeção quando o container muda de tamanho: o
 * enquadramento que a pessoa ajustou se perderia só por abrir o menu. Além
 * disso o painel direito, as legendas e o robô são `position: absolute` ancorados
 * nesse mesmo container, e saltariam todos juntos.
 *
 * Os handlers são os mesmos de antes — isto aqui é troca de apresentação, não
 * de comportamento.
 */
function HeaderMenu({
  onAbrirEstatisticas,
  onAbrirOportunidades,
  onAbrirEmendas,
  onAbrirDesastres,
}: {
  onAbrirEstatisticas: () => void;
  onAbrirOportunidades: () => void;
  onAbrirEmendas: () => void;
  onAbrirDesastres: () => void;
}) {
  const [aberto, setAberto] = useState(false);
  // A gaveta continua no DOM durante a animação de saída; `aberto` manda na
  // direção, `montado` na existência.
  const [montado, setMontado] = useState(false);
  const gatilho = useRef<HTMLButtonElement | null>(null);
  const painel = useRef<HTMLDivElement | null>(null);
  const estavaAberta = useRef(false);
  const tituloId = useId();

  const areas = [
    {
      id: "history",
      Icone: History,
      titulo: "Histórico e salvos",
      descricao: "municípios visitados e favoritos",
      acao: () => pedirAbrirAba("history", { expandir: true }),
    },
    {
      id: "estatisticas",
      Icone: BarChart3,
      titulo: "Estatísticas",
      descricao: `campanhas de ${CANDIDATA.nomeCompleto}`,
      acao: onAbrirEstatisticas,
    },
    {
      id: "oportunidades",
      Icone: Compass,
      titulo: "Oportunidades",
      descricao: "onde investir, por tipo de território",
      acao: onAbrirOportunidades,
    },
    {
      id: "emendas",
      Icone: Landmark,
      titulo: "Emendas",
      descricao: "recursos federais por município e partido",
      acao: onAbrirEmendas,
    },
    {
      id: "desastres",
      Icone: CloudLightning,
      titulo: "Desastres",
      descricao: "eventos, impactos e recorrência municipal",
      acao: onAbrirDesastres,
    },
  ];

  /* Desmontagem atrasada pelo tempo da animação de saída. Com movimento
     reduzido não há animação, então também não há espera. */
  useEffect(() => {
    if (aberto) {
      setMontado(true);
      return;
    }
    if (!montado) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setMontado(false);
      return;
    }
    const tempo = setTimeout(() => setMontado(false), 190);
    return () => clearTimeout(tempo);
  }, [aberto, montado]);

  /*
    Escape e armadilha de foco. Um diálogo modal que deixa o Tab escapar para o
    mapa atrás é modal só no atributo: quem navega por teclado sai da gaveta sem
    perceber e não acha o caminho de volta.
  */
  useEffect(() => {
    if (!aberto || !montado) return;
    const caixa = painel.current;
    if (!caixa) return;

    const focaveis = () =>
      Array.from(
        caixa.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((elemento) => !elemento.hasAttribute("disabled"));

    focaveis()[0]?.focus();

    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") {
        setAberto(false);
        return;
      }
      if (evento.key !== "Tab") return;
      const lista = focaveis();
      if (lista.length === 0) return;
      const primeiro = lista[0];
      const ultimo = lista[lista.length - 1];
      const ativo = document.activeElement;
      const dentro = ativo instanceof Node && caixa.contains(ativo);
      if (evento.shiftKey && (ativo === primeiro || !dentro)) {
        evento.preventDefault();
        ultimo.focus();
      } else if (!evento.shiftKey && (ativo === ultimo || !dentro)) {
        evento.preventDefault();
        primeiro.focus();
      }
    };

    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [aberto, montado]);

  /* O foco volta para o ☰ — e só quando a gaveta REALMENTE esteve aberta, para
     não roubar o foco de ninguém na primeira renderização. */
  useEffect(() => {
    if (aberto) {
      estavaAberta.current = true;
      return;
    }
    if (!estavaAberta.current) return;
    estavaAberta.current = false;
    gatilho.current?.focus();
  }, [aberto]);

  return (
    <>
      <button
        ref={gatilho}
        type="button"
        className="header-menu__trigger"
        aria-haspopup="dialog"
        aria-expanded={aberto}
        aria-controls="gaveta-de-areas"
        title="Mais áreas"
        onClick={() => setAberto((atual) => !atual)}
      >
        <Menu size={18} aria-hidden />
        <span className="sr-only">Abrir menu de áreas</span>
      </button>

      {montado && (
        <>
          <div
            className={aberto ? "gaveta__veu" : "gaveta__veu is-saindo"}
            onClick={() => setAberto(false)}
            aria-hidden
          />
          <div
            ref={painel}
            id="gaveta-de-areas"
            className={aberto ? "gaveta" : "gaveta is-saindo"}
            role="dialog"
            aria-modal="true"
            aria-labelledby={tituloId}
          >
            <header className="gaveta__cabecalho">
              <h2 id={tituloId}>Áreas</h2>
              <button
                type="button"
                className="gaveta__fechar"
                onClick={() => setAberto(false)}
              >
                <X size={18} aria-hidden />
                <span className="sr-only">Fechar menu de áreas</span>
              </button>
            </header>

            <nav className="gaveta__nav">
              {areas.map(({ id, Icone, titulo, descricao, acao }) => (
                <button
                  key={id}
                  type="button"
                  className="gaveta__item"
                  onClick={() => {
                    setAberto(false);
                    acao();
                  }}
                >
                  <Icone size={18} aria-hidden />
                  <span className="gaveta__item-titulo">{titulo}</span>
                  <small className="gaveta__item-descricao">{descricao}</small>
                </button>
              ))}
            </nav>
          </div>
        </>
      )}
    </>
  );
}
