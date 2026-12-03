import type { Unidade } from "./types";
import { isFracionado } from "./types";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** Postgres `numeric` chega como string via PostgREST — normaliza tudo para number. */
export function num(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "string") return Number(v) || 0;
  return 0;
}

export function formatBRL(v: unknown): string {
  return brl.format(num(v));
}

export function formatQtd(v: unknown, unidade: Unidade): string {
  const n = num(v);
  const casas = unidade === "KG" ? 3 : isFracionado(unidade) ? 2 : 0;
  const s = n.toLocaleString("pt-BR", {
    minimumFractionDigits: Number.isInteger(n) ? 0 : Math.min(casas, 1),
    maximumFractionDigits: casas,
  });
  return `${s} ${unidade}`;
}

/** Aceita "1,5", "1.5", "1.234,56" e "R$ 12,90". Retorna NaN se inválido. */
export function parseDecimal(input: string): number {
  let s = input.replace(/[^\d,.-]/g, "").trim();
  if (!s) return NaN;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  return Number(s);
}

/** Converte número para string editável no padrão brasileiro ("12,90"). */
export function toInput(v: unknown, casas = 2): string {
  const n = num(v);
  if (!n) return "";
  return n.toFixed(casas).replace(/\.?0+$/, "").replace(".", ",");
}

/** Valida dígito verificador de EAN-8/EAN-13/UPC-A/GTIN-14. */
export function isValidGtin(code: string): boolean {
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false;
  const digits = code.split("").map(Number);
  const check = digits.pop()!;
  const sum = digits
    .reverse()
    .reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

export function errorMessage(e: unknown): string {
  if (e && typeof e === "object" && "message" in e) {
    const msg = String((e as { message: unknown }).message);
    if (msg.includes("duplicate key") && msg.includes("codigo")) return "Já existe um produto com esse código.";
    return msg;
  }
  return "Erro inesperado.";
}
