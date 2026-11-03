/**
 * Peças de texto do agente de dados.
 *
 * O agente responde só com o que está carregado na plataforma; a procedência
 * (fonte, pleito e ano) vem no próprio texto, exigida pelo system prompt, e as
 * ferramentas consultadas ficam em `mensagem.ferramentas` só para depuração.
 * O modelo às vezes devolve Markdown: a resposta vira blocos e trechos React
 * (negrito vira <strong>, o resto é texto). Nunca HTML por string: o conteúdo
 * vem de fora.
 */
import { useMemo } from "react";
import { formatarRespostaAgente } from "../../utils/agentText";
import type { TrechoAgente } from "../../utils/agentText";


export function Trechos(props: { trechos: TrechoAgente[] }) {
  return (
    <>
      {props.trechos.map((trecho, indice) =>
        trecho.forte ? (
          <strong key={indice}>{trecho.texto}</strong>
        ) : (
          <span key={indice}>{trecho.texto}</span>
        ),
      )}
    </>
  );
}

export function RespostaFormatada(props: { texto: string }) {
  const blocos = useMemo(() => formatarRespostaAgente(props.texto), [props.texto]);
  return (
    <>
      {blocos.map((bloco, indice) => {
        if (bloco.tipo === "titulo") {
          return (
            <p className="agent-message__titulo" key={indice}>
              <Trechos trechos={bloco.trechos} />
            </p>
          );
        }
        if (bloco.tipo === "lista") {
          const Lista = bloco.ordenada ? "ol" : "ul";
          return (
            <Lista className="agent-message__lista" key={indice}>
              {bloco.itens.map((item, posicao) => (
                <li key={posicao}>
                  <Trechos trechos={item} />
                </li>
              ))}
            </Lista>
          );
        }
        return (
          <p key={indice}>
            <Trechos trechos={bloco.trechos} />
          </p>
        );
      })}
    </>
  );
}
