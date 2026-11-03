/**
 * Navegação da janela Estatísticas: visão geral da carreira e os grupos de eleições.
 *
 * - Os grupos (municipais; federais e estaduais) são derivados do dado: eleição nova no
 *   JSON cai no grupo certo.
 * - Cada grupo fecha com o item "Geral", a leitura que atravessa todas as eleições do
 *   universo; só aparece com dois pleitos ou mais (sem isso não há crescimento a comparar).
 */
import { Landmark, MapPin, TrendingUp } from "lucide-react";
import type { CandidateContest } from "../../types/candidate/index.ts";
import { getOfficeShort } from "../../utils/candidate";
import type { groupContests } from "../../utils/candidateStats/index.ts";
import { type StatsView, classe } from "./comum.ts";

export function NavItem({
  id,
  active,
  year,
  office,
  round,
  onSelect,
}: {
  id: string;
  active: boolean;
  year: number;
  office: string;
  round: number;
  onSelect: (id: string) => void;
}) {
  return (
    <button
      type="button"
      className={classe(active ? "stats-nav__item stats-nav__item--active" : "stats-nav__item")}
      aria-current={active ? "page" : undefined}
      onClick={() => onSelect(id)}
    >
      <strong>{year}</strong>
      <span>
        {office}
        {round > 1 ? ` · ${round}º turno` : ""}
      </span>
    </button>
  );
}

export function NavGeral({
  id,
  active,
  onSelect,
}: {
  id: string;
  active: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <button
      type="button"
      className={classe(
        active
          ? "stats-nav__item stats-nav__item--geral stats-nav__item--active"
          : "stats-nav__item stats-nav__item--geral"
      )}
      aria-current={active ? "page" : undefined}
      onClick={() => onSelect(id)}
    >
      <strong>
        <TrendingUp size={13} aria-hidden /> Geral
      </strong>
      <span>crescimento entre as eleições</span>
    </button>
  );
}

function GrupoDaNavegacao({
  rotulo,
  icone,
  pleitos,
  geral,
  view,
  onSelect,
}: {
  rotulo: string;
  icone: "municipal" | "federal";
  pleitos: CandidateContest[];
  geral: StatsView;
  view: StatsView;
  onSelect: (view: StatsView) => void;
}) {
  if (pleitos.length === 0) return null;
  return (
    <>
      <span className={classe("stats-nav__group")}>
        {icone === "municipal" ? <MapPin size={12} aria-hidden /> : <Landmark size={12} aria-hidden />} {rotulo}
      </span>
      {pleitos.map((item) => (
        <NavItem
          key={item.id}
          id={item.id}
          active={view === item.id}
          year={item.electionYear}
          office={getOfficeShort(item.officeCode, item.officeName)}
          round={item.round}
          onSelect={onSelect}
        />
      ))}
      {pleitos.length > 1 && <NavGeral id={geral} active={view === geral} onSelect={onSelect} />}
    </>
  );
}

export function NavegacaoDasEstatisticas({
  groups,
  view,
  onSelect,
}: {
  groups: ReturnType<typeof groupContests>;
  view: StatsView;
  onSelect: (view: StatsView) => void;
}) {
  return (
    <nav className={classe("stats-nav")} aria-label="Seções das estatísticas">
      <button
        type="button"
        className={classe(view === "overview" ? "stats-nav__item stats-nav__item--active" : "stats-nav__item")}
        aria-current={view === "overview" ? "page" : undefined}
        onClick={() => onSelect("overview")}
      >
        <TrendingUp size={14} aria-hidden />
        <span>Visão geral</span>
      </button>

      <GrupoDaNavegacao
        rotulo="Municipais"
        icone="municipal"
        pleitos={groups.municipais}
        geral="geral:municipais"
        view={view}
        onSelect={onSelect}
      />
      <GrupoDaNavegacao
        rotulo="Federais e estaduais"
        icone="federal"
        pleitos={groups.federaisEstaduais}
        geral="geral:federaisEstaduais"
        view={view}
        onSelect={onSelect}
      />
    </nav>
  );
}
