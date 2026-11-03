/**
 * Aba Resumo do município selecionado (ou do estado, sem seleção).
 *
 * O cartão da candidata vem logo depois do eleitorado: quem clica num município quer
 * saber quantos eleitores tem ali e como a candidata foi ali.
 */
import type {
  ElectorateMetadata,
  MunicipalitySelection,
} from "../../types/electorate";
import type { SocioeconomicMetadata } from "../../types/socioeconomic";
import type { SelectedTerritorialLocation } from "../../types/search";
import { percentage } from "../../utils/electorate";
import { getTopElectoratePercent } from "../../utils/workspace";
import { CandidateMunicipioCard } from "./CandidateMunicipioCard";
import { EstadoSemSelecao } from "./visao-geral/EstadoSemSelecao.tsx";
import { IdentificacaoDoMunicipio } from "./visao-geral/IdentificacaoDoMunicipio.tsx";
import { LocalBuscado } from "./visao-geral/LocalBuscado.tsx";
import { EleitoradoDoMunicipio } from "./visao-geral/EleitoradoDoMunicipio.tsx";
import { PerfilSocioeconomico } from "./visao-geral/PerfilSocioeconomico.tsx";
import { LeituraRapida } from "./visao-geral/LeituraRapida.tsx";
import { PerfilDemografico } from "./visao-geral/PerfilDemografico.tsx";
import { AcoesDoMunicipio } from "./visao-geral/AcoesDoMunicipio.tsx";
import { FonteDoPerfil } from "./visao-geral/FonteDoPerfil.tsx";

export type OverviewPanelProps = {
  metadata: ElectorateMetadata;
  socioeconomicMetadata: SocioeconomicMetadata;
  selected: MunicipalitySelection | null;
  territorialLocation: SelectedTerritorialLocation | null;
  stateBiometricsPct: number;
  favoritesCount: number;
  historyCount: number;
  comparisonCount: number;
  selectionCount: number;
  isFavorite: boolean;
  isCompared: boolean;
  isInSelection: boolean;
  comparisonFull: boolean;
  selectionFull: boolean;
  onToggleFavorite: () => void;
  onAddToComparison: () => void;
  onOpenComparison: () => void;
  onOpenHistory: () => void;
  onToggleSelection: () => void;
  onOpenSelection: () => void;
  onReset: () => void;
};

export function OverviewPanel(props: OverviewPanelProps) {
  if (!props.selected || !props.selected.metrics) return <EstadoSemSelecao {...props} />;
  return <PerfilDoMunicipio {...props} selected={props.selected} metrics={props.selected.metrics} />;
}

type PropsDoPerfil = OverviewPanelProps & { selected: NonNullable<OverviewPanelProps["selected"]>; metrics: NonNullable<NonNullable<OverviewPanelProps["selected"]>["metrics"]> };

function useVisao({
  metadata,
  socioeconomicMetadata,
  selected,
  metrics,
  territorialLocation,
  stateBiometricsPct,
  isFavorite,
  isCompared,
  isInSelection,
  comparisonFull,
  selectionFull,
  onToggleFavorite,
  onAddToComparison,
  onOpenComparison,
  onToggleSelection,
  onOpenSelection,
  onReset,
}: PropsDoPerfil) {


  const femalePct = percentage(metrics.gender.female, metrics.electorate);
  const malePct = percentage(metrics.gender.male, metrics.electorate);
  const notInformedPct = percentage(
    metrics.gender.notInformed,
    metrics.electorate,
  );
  const topPercent = getTopElectoratePercent(
    metrics.stateRank,
    metadata.municipalityCount,
  );
  const biometricsDifference = metrics.biometricsPct - stateBiometricsPct;
  const biometricsDirection = biometricsDifference >= 0 ? "acima" : "abaixo";

  return { metadata, socioeconomicMetadata, selected, metrics, territorialLocation, stateBiometricsPct, isFavorite, isCompared, isInSelection, comparisonFull, selectionFull, onToggleFavorite, onAddToComparison, onOpenComparison, onToggleSelection, onOpenSelection, onReset, femalePct, malePct, notInformedPct, topPercent, biometricsDifference, biometricsDirection };
}

export type VisaoDoPerfil = ReturnType<typeof useVisao>;

export function PerfilDoMunicipio(props: PropsDoPerfil) {
  const visao = useVisao(props);
  const { selected } = visao;

  return (
    <div className="sidebar-view" role="tabpanel" id="sidebar-overview-panel">
      <IdentificacaoDoMunicipio visao={visao} />

      <LocalBuscado visao={visao} />

      <EleitoradoDoMunicipio visao={visao} />

      <CandidateMunicipioCard ibgeCode={selected.id} />

      <PerfilSocioeconomico visao={visao} />

      <LeituraRapida visao={visao} />

      <PerfilDemografico visao={visao} />

      <AcoesDoMunicipio visao={visao} />

      <FonteDoPerfil visao={visao} />
    </div>
  );
}
