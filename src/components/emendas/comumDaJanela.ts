/**
 * Peças comuns da janela de emendas: classes do módulo CSS e formatação de moeda,
 * número e porcentagem. Ausência nunca vira zero: travessão, como no resto do painel.
 */
import estilos from "./EmendasWindow.module.css";
import { classesDoModulo } from "../../utils/classes";

export const classe = classesDoModulo(estilos);

export const MOEDA = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});

export const NUMERO = new Intl.NumberFormat("pt-BR");

export function moeda(valor: number | null | undefined) {
  return valor === null || valor === undefined ? "—" : MOEDA.format(Number(valor));
}

export function porcentagem(parte: number, total: number) {
  if (!total) return "—";
  return `${((100 * Number(parte)) / Number(total)).toLocaleString("pt-BR", {
    maximumFractionDigits: 1,
  })}%`;
}
