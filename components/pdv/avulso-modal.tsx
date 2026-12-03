"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { formatBRL, parseDecimal } from "@/lib/format";
import { Alert, btn, cn, Field, inputClass, Sheet } from "../ui";
import { arred2 } from "./tipos";

/** Item sem cadastro (serviço, peça avulsa, produto ainda não cadastrado). Não mexe no estoque. */
export function AvulsoModal({
  onConfirm,
  onClose,
}: {
  onConfirm: (nome: string, quantidade: number, preco: number) => void;
  onClose: () => void;
}) {
  const [nome, setNome] = useState("");
  const [preco, setPreco] = useState("");
  const [qtd, setQtd] = useState("1");
  const [erro, setErro] = useState<string | null>(null);

  const p = parseDecimal(preco);
  const q = parseDecimal(qtd);

  function confirmar(e: React.FormEvent) {
    e.preventDefault();
    if (!nome.trim()) return setErro("Descreva o item.");
    if (!(p >= 0)) return setErro("Informe o preço.");
    if (!(q > 0)) return setErro("Quantidade inválida.");
    onConfirm(nome.trim(), q, arred2(p));
  }

  return (
    <Sheet title="Item avulso (sem cadastro)" onClose={onClose}>
      <form onSubmit={confirmar} className="space-y-4">
        <p className="text-sm text-neutral-500">
          Para serviços (corte de chave, corte de cano…) ou produtos ainda não cadastrados. Não baixa estoque.
        </p>
        {erro && <Alert>{erro}</Alert>}
        <Field label="Descrição">
          <input autoFocus value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex: Corte de chave" className={inputClass} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Preço unitário (R$)">
            <input value={preco} onChange={(e) => setPreco(e.target.value)} inputMode="decimal" placeholder="0,00" className={cn(inputClass, "text-xl font-bold")} />
          </Field>
          <Field label="Quantidade">
            <input value={qtd} onChange={(e) => setQtd(e.target.value)} inputMode="decimal" className={cn(inputClass, "text-xl font-bold")} />
          </Field>
        </div>
        <button type="submit" className={cn(btn.base, btn.primary, btn.lg, "w-full")}>
          <Check className="size-6" /> Adicionar {p > 0 && q > 0 ? formatBRL(arred2(p * q)) : ""}
        </button>
      </form>
    </Sheet>
  );
}
