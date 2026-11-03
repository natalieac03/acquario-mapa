/**
 * Diz se os cadastros vêm do banco (API) ou são o exemplo à espera da campanha.
 */
import { AlertTriangle, Database, ShieldCheck } from "lucide-react";
import type { VisaoDosCadastros } from "../CampaignRegistrationsPanel.tsx";

export function ModoDaBase({ visao }: { visao: VisaoDosCadastros }) {
  const { model, mode, error, onReload } = visao;
  return (
    <>
        <div className={`registration-mode ${mode === "api" ? "registration-mode--api" : ""}`}>
          {mode === "api" ? <Database size={15} /> : <AlertTriangle size={15} />}
          <div>
            <strong>{mode === "api" ? "Banco conectado" : "A preencher"}</strong>
            <span>
              {mode === "api"
                ? "Cadastros persistidos pela API protegida."
                : "Módulo pronto, à espera dos cadastros da campanha. Os números abaixo são de exemplo e serão substituídos conforme a demanda."}
            </span>
          </div>
          {mode === "api" && error && (
            <button type="button" onClick={onReload}>Tentar novamente</button>
          )}
        </div>

        <div className="registration-privacy-note" role="note">
          <ShieldCheck size={16} />
          <span>
            CEP completo é descartado após a localização. Coordenadas são
            arredondadas e bolhas com menos de {model.privacyThreshold} cadastros
            ficam ocultas.
          </span>
        </div>
    </>
  );
}
