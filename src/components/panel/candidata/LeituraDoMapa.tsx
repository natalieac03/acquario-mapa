/**
 * Frase sobre o que o MAPA mostra agora na camada da candidata. Sem ela, um mapa quase
 * todo cinza (o caso do pleito municipal) pareceria defeito e "por 1.000" seria lido
 * como "por 1.000 habitantes".
 */
import type { VisaoDaCandidata } from "../CandidatePanel.tsx";

export function LeituraDoMapa({ visao }: { visao: VisaoDaCandidata }) {
  const { layerModel, escopo } = visao;
  return (
    <>
        {layerModel && (
          <p className="candidate-metric-note">
            {escopo ? (
              <>
                O mapa está pintado por este pleito: disputa municipal em{" "}
                <strong>{escopo.nome}</strong>. Os demais municípios ficam em
                cinza porque ela não estava na urna deles — não porque tiveram
                zero voto, e por isso ficam fora do ranking e da escala.
              </>
            ) : (
              <>
                O mapa está pintado por esta leitura:{" "}
                <strong>{layerModel.metric.label.toLowerCase()}</strong> no pleito
                selecionado.{" "}
                {layerModel.denominadorNota ??
                  "Município sem voto apurado dela neste pleito conta como zero voto apurado."}
              </>
            )}
          </p>
        )}
    </>
  );
}
