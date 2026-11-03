/**
 * Rodapé da janela de emendas: a fonte e o critério territorial
 * (município do proponente).
 */
import { classe } from "../comumDaJanela.ts";

export function RodapeDaJanela() {
  return (
    <>
        <footer className={classe("emendas-rodape")}>
          Fonte: Transferegov (SICONV), emendas vinculadas a propostas de proponentes do
          estado. O recorte territorial é por município DO PROPONENTE, não pelo local de
          execução da obra.
        </footer>
    </>
  );
}
