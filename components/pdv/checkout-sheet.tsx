"use client";

import { useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { errorMessage, formatBRL, parseDecimal } from "@/lib/format";
import { FORMAS_PAGAMENTO, type FormaPagamento, type Venda } from "@/lib/types";
import { Alert, btn, cn, Field, inputClass, Sheet } from "../ui";
import { arred2, subtotalItem, type ItemCarrinho } from "./tipos";

export function CheckoutSheet({
  itens,
  onFinalizado,
  onClose,
}: {
  itens: ItemCarrinho[];
  onFinalizado: (venda: Venda) => void;
  onClose: () => void;
}) {
  const [forma, setForma] = useState<FormaPagamento>("DINHEIRO");
  const [desconto, setDesconto] = useState("");
  const [recebido, setRecebido] = useState("");
  const [cliente, setCliente] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [faltaEstoque, setFaltaEstoque] = useState<string | null>(null);

  const subtotal = arred2(itens.reduce((s, i) => s + subtotalItem(i), 0));
  const desc = desconto ? parseDecimal(desconto) : 0;
  const total = arred2(Math.max(subtotal - (Number.isNaN(desc) ? 0 : desc), 0));
  const rec = recebido ? parseDecimal(recebido) : NaN;
  const troco = forma === "DINHEIRO" && rec >= total ? arred2(rec - total) : null;

  const sugestoes = Array.from(new Set([total, Math.ceil(total / 10) * 10, Math.ceil(total / 50) * 50, Math.ceil(total / 100) * 100]))
    .filter((v) => v >= total && v > 0)
    .slice(0, 4);

  async function finalizar(permitirNegativo = false) {
    setErro(null);
    setFaltaEstoque(null);
    if (Number.isNaN(desc) || desc < 0) return setErro("Desconto inválido.");
    if (desc > subtotal) return setErro("Desconto maior que o total.");
    if (forma === "DINHEIRO" && recebido && (Number.isNaN(rec) || rec < total))
      return setErro("Valor recebido menor que o total.");
    if (forma === "FIADO" && !cliente.trim()) return setErro("Informe o nome do cliente para venda fiado.");

    setEnviando(true);
    try {
      const { data, error } = await createClient().rpc("finalizar_venda", {
        p_itens: itens.map((i) =>
          i.produto_id
            ? { produto_id: i.produto_id, quantidade: i.quantidade, preco_unitario: i.preco_unitario }
            : {
                produto_id: null,
                nome: i.nome,
                unidade: i.unidade,
                quantidade: i.quantidade,
                preco_unitario: i.preco_unitario,
                preco_custo: i.preco_custo,
              },
        ),
        p_forma_pagamento: forma,
        p_desconto: desc || 0,
        p_valor_recebido: forma === "DINHEIRO" && !Number.isNaN(rec) ? rec : null,
        p_cliente_nome: cliente.trim() || null,
        p_observacao: null,
        p_permitir_estoque_negativo: permitirNegativo,
      });
      if (error) throw error;
      onFinalizado(data as Venda);
    } catch (e) {
      const msg = errorMessage(e);
      if (/Estoque insuficiente/i.test(msg)) setFaltaEstoque(msg);
      else setErro(msg);
      setEnviando(false);
    }
  }

  return (
    <Sheet title="Finalizar venda" onClose={onClose}>
      <div className="space-y-4">
        <div className="rounded-2xl bg-black p-4 text-white">
          <div className="flex justify-between text-neutral-300">
            <span>
              {itens.length} {itens.length === 1 ? "item" : "itens"}
            </span>
            <span>{formatBRL(subtotal)}</span>
          </div>
          {desc > 0 && (
            <div className="flex justify-between text-neutral-300">
              <span>Desconto</span>
              <span>− {formatBRL(desc)}</span>
            </div>
          )}
          <div className="mt-1 flex items-end justify-between">
            <span className="text-lg">Total</span>
            <span className="text-4xl font-black text-brand-500">{formatBRL(total)}</span>
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-sm font-semibold text-neutral-700">Forma de pagamento</span>
          <div className="grid grid-cols-3 gap-2">
            {FORMAS_PAGAMENTO.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setForma(f.value)}
                className={cn(
                  "h-14 rounded-xl text-base font-bold ring-1",
                  forma === f.value ? "bg-brand-500 text-black ring-brand-500" : "bg-white text-neutral-700 ring-neutral-300",
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {forma === "DINHEIRO" && (
          <div className="space-y-2">
            <Field label="Valor recebido (R$)">
              <input
                value={recebido}
                onChange={(e) => setRecebido(e.target.value)}
                inputMode="decimal"
                placeholder={formatBRL(total)}
                className={cn(inputClass, "text-xl font-bold")}
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              {sugestoes.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setRecebido(v.toFixed(2).replace(".", ","))}
                  className="h-11 rounded-full bg-white px-4 font-semibold ring-1 ring-neutral-300 active:bg-neutral-100"
                >
                  {v === total ? "Exato" : formatBRL(v)}
                </button>
              ))}
            </div>
            {troco !== null && (
              <div className="flex items-center justify-between rounded-xl bg-emerald-50 p-3 ring-1 ring-emerald-200">
                <span className="font-semibold text-emerald-800">Troco</span>
                <span className="text-2xl font-black text-emerald-800">{formatBRL(troco)}</span>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Desconto (R$)">
            <input value={desconto} onChange={(e) => setDesconto(e.target.value)} inputMode="decimal" placeholder="0,00" className={inputClass} />
          </Field>
          <Field label={forma === "FIADO" ? "Cliente (obrigatório)" : "Cliente (opcional)"}>
            <input value={cliente} onChange={(e) => setCliente(e.target.value)} placeholder="Nome" className={inputClass} />
          </Field>
        </div>

        {erro && <Alert>{erro}</Alert>}
        {faltaEstoque && (
          <div className="space-y-2 rounded-xl bg-amber-50 p-3 ring-1 ring-amber-300">
            <p className="text-amber-900">{faltaEstoque}</p>
            <p className="text-sm text-amber-800">
              Se o produto está na loja mas o estoque do sistema está desatualizado, você pode vender mesmo assim (o
              estoque ficará negativo até a próxima entrada).
            </p>
            <button
              type="button"
              disabled={enviando}
              onClick={() => void finalizar(true)}
              className={cn(btn.base, btn.dark, btn.md, "w-full")}
            >
              Vender mesmo assim
            </button>
          </div>
        )}

        <button
          type="button"
          disabled={enviando}
          onClick={() => void finalizar(false)}
          className={cn(btn.base, btn.primary, "h-16 w-full text-xl")}
        >
          {enviando ? <Loader2 className="size-7 animate-spin" /> : <CheckCircle2 className="size-7" />}
          Confirmar {formatBRL(total)}
        </button>
      </div>
    </Sheet>
  );
}
