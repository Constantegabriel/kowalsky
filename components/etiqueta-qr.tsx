"use client";

import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Minus, Plus, Printer } from "lucide-react";
import { formatBRL } from "@/lib/format";
import type { Produto } from "@/lib/types";
import { btn, Card, cn } from "./ui";

type Tamanho = "pequena" | "grande";

const TAMANHOS: Record<Tamanho, { label: string; w: string; h: string; qr: number }> = {
  pequena: { label: "Gaveta 50×30 mm", w: "50mm", h: "30mm", qr: 88 },
  grande: { label: "Prateleira 100×50 mm", w: "100mm", h: "50mm", qr: 150 },
};

export function EtiquetaQr({ produto }: { produto: Produto }) {
  const [tamanho, setTamanho] = useState<Tamanho>("pequena");
  const [copias, setCopias] = useState(1);
  const [mostrarPreco, setMostrarPreco] = useState(true);
  const t = TAMANHOS[tamanho];

  const etiqueta = (
    <div
      className="flex items-center gap-[2mm] overflow-hidden rounded-[1mm] border border-dashed border-neutral-400 bg-white p-[2mm] text-black print:border-neutral-300"
      style={{ width: t.w, height: t.h, breakInside: "avoid" }}
    >
      <QRCodeSVG value={produto.codigo} size={t.qr} level="M" marginSize={0} className="h-full w-auto shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col justify-between self-stretch">
        <p className={cn("leading-tight font-bold", tamanho === "pequena" ? "line-clamp-3 text-[9pt]" : "line-clamp-3 text-[14pt]")}>
          {produto.nome}
        </p>
        <div>
          {mostrarPreco && (
            <p className={cn("leading-none font-black", tamanho === "pequena" ? "text-[11pt]" : "text-[20pt]")}>
              {formatBRL(produto.preco_venda)}
              <span className={cn("font-semibold", tamanho === "pequena" ? "text-[7pt]" : "text-[10pt]")}>/{produto.unidade}</span>
            </p>
          )}
          <p className={cn("font-mono", tamanho === "pequena" ? "text-[7pt]" : "text-[10pt]")}>{produto.codigo}</p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <Card className="no-print space-y-4">
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(TAMANHOS) as Tamanho[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTamanho(k)}
              className={cn(
                "h-14 rounded-xl text-sm font-semibold ring-1",
                tamanho === k ? "bg-black text-brand-500 ring-black" : "bg-white text-neutral-700 ring-neutral-300",
              )}
            >
              {TAMANHOS[k].label}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between">
          <span className="font-semibold">Cópias</span>
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setCopias((c) => Math.max(1, c - 1))} className={cn(btn.base, btn.secondary, "size-12")}>
              <Minus className="size-5" />
            </button>
            <span className="w-8 text-center text-xl font-bold">{copias}</span>
            <button type="button" onClick={() => setCopias((c) => Math.min(60, c + 1))} className={cn(btn.base, btn.secondary, "size-12")}>
              <Plus className="size-5" />
            </button>
          </div>
        </div>
        <label className="flex items-center justify-between">
          <span className="font-semibold">Mostrar preço</span>
          <input type="checkbox" checked={mostrarPreco} onChange={(e) => setMostrarPreco(e.target.checked)} className="size-7 accent-black" />
        </label>
        <button type="button" onClick={() => window.print()} className={cn(btn.base, btn.primary, btn.lg, "w-full")}>
          <Printer className="size-6" /> Imprimir
        </button>
        <p className="text-sm text-neutral-500">
          Dica: no celular, &quot;Imprimir&quot; também permite salvar em PDF ou enviar para impressora térmica/Bluetooth.
        </p>
      </Card>

      <div className="flex flex-wrap justify-center gap-[2mm] print:justify-start">
        {Array.from({ length: copias }, (_, i) => (
          <div key={i}>{etiqueta}</div>
        ))}
      </div>
    </>
  );
}
