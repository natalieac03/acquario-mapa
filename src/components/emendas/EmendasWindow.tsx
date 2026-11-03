/**
 * Janela de emendas do menu ☰: quanto o orçamento federal destinou ao estado (ou
 * ao município selecionado no mapa), onde caiu e por qual legenda.
 *
 * Regra editorial: cerca de METADE do dinheiro não tem partido, e isso não é
 * dado faltando. Emenda de bancada pertence à bancada; de comissão, à comissão;
 * de relator geral, a ninguém em particular. Um gráfico de partido que
 * escondesse essa fatia somaria menos que o total do estado, e num painel de
 * campanha isso vira munição errada: as duas categorias aparecem na lista, com
 * rótulo em português, e o cabeçalho declara a cobertura antes de qualquer
 * número por legenda. Enquanto os dados descem, a janela é só o aviso de
 * carregamento.
 */
import { classe } from "./comumDaJanela.ts";
import { LoaderCircle } from "lucide-react";
import { useMemo, useState } from "react";
import { JANELAS, type JanelaId, useEmendas } from "../../hooks/useEmendas";
import { CabecalhoDaJanela } from "./janela/CabecalhoDaJanela.tsx";
import { PeriodoDaJanela } from "./janela/PeriodoDaJanela.tsx";
import { ErroDaJanela } from "./janela/ErroDaJanela.tsx";
import { TotaisDasEmendas } from "./janela/TotaisDasEmendas.tsx";
import { RecorteDaJanela } from "./janela/RecorteDaJanela.tsx";
import { EmendasPorPartido } from "./janela/EmendasPorPartido.tsx";
import { MunicipiosQueMaisReceberam } from "./janela/MunicipiosQueMaisReceberam.tsx";
import { EmendasPorParlamentar } from "./janela/EmendasPorParlamentar.tsx";
import { RodapeDaJanela } from "./janela/RodapeDaJanela.tsx";





type Props = {
  onClose: () => void;
  municipioIbge?: string | null;
  municipioNome?: string | null;
};

function CarregandoEmendas() {
  return (
    <div className={classe("stats-window stats-window--loading")} role="status" aria-live="polite">
      <LoaderCircle className={classe("spin")} size={18} />
      Carregando emendas parlamentares…
    </div>
  );
}

function useVisao({ onClose, municipioIbge = null, municipioNome }: Props) {
  const [recorteMunicipal, setRecorteMunicipal] = useState(Boolean(municipioIbge));
  const [janela, setJanela] = useState<JanelaId>("2018");
  const ibge = recorteMunicipal ? municipioIbge : null;
  const anoMin = JANELAS.find((item) => item.id === janela)?.anoMin ?? 2018;
  const { carregando, erro, resumo, municipios, partidos, parlamentares } =
    useEmendas(ibge, anoMin);

  const totalDoRecorte = useMemo(
    () => partidos.reduce((soma, item) => soma + Number(item.valor_emendas), 0),
    [partidos],
  );

  const maiorValorMunicipio = municipios[0]?.valor_emendas ?? 0;

  return { onClose, municipioIbge, municipioNome, recorteMunicipal, setRecorteMunicipal, janela, setJanela, ibge, anoMin, carregando, erro, resumo, municipios, partidos, parlamentares, totalDoRecorte, maiorValorMunicipio };
}

export type VisaoDaJanela = ReturnType<typeof useVisao>;

export function EmendasWindow(props: Props) {
  const visao = useVisao(props);
  if (visao.carregando) return <CarregandoEmendas />;
  const { erro } = visao;

  return (
    <div className={classe("stats-window")} role="dialog" aria-label="Emendas parlamentares">
      <CabecalhoDaJanela visao={visao} />

      <PeriodoDaJanela visao={visao} />

      <ErroDaJanela visao={visao} />

      <TotaisDasEmendas visao={visao} />

      <RecorteDaJanela visao={visao} />

      {!erro && (
      <>
      <EmendasPorPartido visao={visao} />

      <MunicipiosQueMaisReceberam visao={visao} />

      <EmendasPorParlamentar visao={visao} />

      </>
      )}

      <RodapeDaJanela />
    </div>
  );
}
