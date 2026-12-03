"use client";

import { Delete } from "lucide-react";
import { cn } from "./ui";

const TECLAS = ["7", "8", "9", "4", "5", "6", "1", "2", "3", ",", "0", "⌫"];

/** Teclado numérico grande (aceita vírgula decimal). */
export function Numpad({
  value,
  onChange,
  decimais = 3,
  permitirDecimal = true,
}: {
  value: string;
  onChange: (v: string) => void;
  decimais?: number;
  permitirDecimal?: boolean;
}) {
  function tecla(t: string) {
    if (t === "⌫") return onChange(value.slice(0, -1));
    if (t === ",") {
      if (!permitirDecimal || value.includes(",")) return;
      return onChange((value || "0") + ",");
    }
    const [, dec] = value.split(",");
    if (dec !== undefined && dec.length >= decimais) return;
    if (value === "0") return onChange(t);
    if (value.replace(",", "").length >= 9) return;
    onChange(value + t);
  }

  return (
    <div className="grid grid-cols-3 gap-2">
      {TECLAS.map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => tecla(t)}
          disabled={t === "," && !permitirDecimal}
          className={cn(
            "grid h-16 place-items-center rounded-xl text-2xl font-bold active:scale-95 disabled:opacity-30",
            t === "⌫" ? "bg-neutral-200 text-neutral-800" : "bg-white text-black ring-1 ring-neutral-300 active:bg-neutral-100",
          )}
          aria-label={t === "⌫" ? "Apagar" : t}
        >
          {t === "⌫" ? <Delete className="size-7" /> : t}
        </button>
      ))}
    </div>
  );
}
