"use client";

import { useState } from "react";
import { Check, Trash2 } from "lucide-react";
import { formatBRL, formatQtd, num, parseDecimal, toInput } from "@/lib/format";
import { isFracionado } from "@/lib/types";
import { Numpad } from "../numpad";
import { btn, cn, Sheet } from "../ui";
import { arred2, type ItemCarrinho } from "./tipos";

const ATALHOS: Record<string, string[]> = {
  MT: ["0,5", "1", "1,5", "2", "3", "5", "10", "50"],
  KG: ["0,1", "0,25", "0,5", "1", "2", "5"],
  UN: ["1", "2", "5", "10", "20", "50", "100"],
  CX: ["1", "2", "3", "5", "10"],
};

export function QuantidadeModal({
  item,
  novo,
  onConfirm,
  onRemove,
  onClose,
}: {
  item: ItemCarrinho;
  novo: boolean;
  onConfirm: (quantidade: number, preco: number) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const fracionado = isFracionado(item.unidade);
  const [aba, setAba] = useState<"qtd" | "preco">("qtd");
  const [qtd, setQtd] = useState(novo && fracionado ? "" : toInput(item.quantidade, 3) || "1");
  const [preco, setPreco] = useState(toInput(item.preco_unitario, 2) || "0");

  const q = parseDecimal(qtd);
  const p = parseDecimal(preco);
  const valido = q > 0 && p >= 0 && (fracionado || Number.isInteger(q));
  const semEstoque = item.estoque !== null && valido && q > num(item.estoque);

  return (
    <Sheet title={item.nome} onClose={onClose}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ["qtd", `Quantidade (${item.unidade})`],
              ["preco", "Preço unitário"],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              onClick={() => setAba(k)}
              className={cn(
                "h-12 rounded-xl text-sm font-semibold ring-1",
                aba === k ? "bg-black text-brand-500 ring-black" : "bg-white text-neutral-700 ring-neutral-300",
              )}
            >
              {l}
            </button>
          ))}
        </div>

        <div className="rounded-2xl bg-white p-4 text-right ring-1 ring-neutral-200">
          <p className="text-sm text-neutral-500">
            {aba === "qtd" ? `Quantidade em ${item.unidade}` : `Preço por ${item.unidade}`}
          </p>
          <p className="min-h-12 font-mono text-4xl font-bold">
            {aba === "qtd" ? qtd || <span className="text-neutral-300">0</span> : `R$ ${preco || "0"}`}
          </p>
          <p className="mt-1 text-base">
            {valido ? (
              <>
                {formatQtd(q, item.unidade)} × {formatBRL(p)} = <b className="text-lg">{formatBRL(arred2(q * p))}</b>
              </>
            ) : (
              <span className="text-neutral-400">
                {!fracionado && q > 0 && !Number.isInteger(q) ? `${item.unidade} só aceita inteiro` : "Digite a quantidade"}
              </span>
            )}
          </p>
          {semEstoque && (
            <p className="mt-1 text-sm font-semibold text-red-600">
              Atenção: só há {formatQtd(item.estoque, item.unidade)} em estoque
            </p>
          )}
        </div>

        {aba === "qtd" && (
          <div className="flex flex-wrap gap-2">
            {(ATALHOS[item.unidade] ?? []).map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => setQtd(a)}
                className="h-11 min-w-14 rounded-full bg-white px-3 font-semibold ring-1 ring-neutral-300 active:bg-neutral-100"
              >
                {a}
              </button>
            ))}
          </div>
        )}

        {aba === "qtd" ? (
          <Numpad value={qtd} onChange={setQtd} permitirDecimal={fracionado} decimais={3} />
        ) : (
          <Numpad value={preco} onChange={setPreco} decimais={2} />
        )}

        <div className="flex gap-2 pt-1">
          {!novo && (
            <button type="button" onClick={onRemove} className={cn(btn.base, btn.danger, btn.lg, "w-16 px-0")} aria-label="Remover item">
              <Trash2 className="size-6" />
            </button>
          )}
          <button
            type="button"
            disabled={!valido}
            onClick={() => onConfirm(q, arred2(p))}
            className={cn(btn.base, btn.primary, btn.lg, "flex-1")}
          >
            <Check className="size-6" /> {novo ? "Adicionar" : "Atualizar"}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
