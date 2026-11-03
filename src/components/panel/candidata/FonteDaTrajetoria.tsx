/**
 * Link para a fonte do TSE da trajetória, com pleitos e anos cobertos.
 */
import { ExternalLink } from "lucide-react";
import { dataset } from "./comum.ts";

export function FonteDaTrajetoria() {
  return (
    <>
        {dataset.metadata.sourceUrl && (
          <a
            className="analysis-source candidate-source"
            href={dataset.metadata.sourceUrl}
            target="_blank"
            rel="noreferrer"
          >
            <span>TSE · Votação nominal por seção</span>
            <strong>
              {dataset.metadata.pleitos} pleitos ·{" "}
              {dataset.metadata.anos.join(", ")}
            </strong>
            <ExternalLink size={13} />
          </a>
        )}
    </>
  );
}
