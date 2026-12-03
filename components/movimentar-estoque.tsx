"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownToLine, ArrowUpFromLine, ClipboardCheck, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { errorMessage, parseDecimal } from "@/lib/format";
import { isFracionado, type Produto, type TipoMovimentacao } from "@/lib/types";
import { Alert, btn, Card, cn, Field, inputClass } from "./ui";

const TIPOS: { value: TipoMovimentacao; label: string; icon: typeof ArrowDownToLine }[] = [
  { value: "ENTRADA", label: "Entrada", icon: ArrowDownToLine },
  { value: "SAIDA", label: "Saída", icon: ArrowUpFromLine },
  { value: "AJUSTE", label: "Contagem", icon: ClipboardCheck },
];

export function MovimentarEstoque({ produto }: { produto: Produto }) {
  const router = useRouter();
  const [tipo, setTipo] = useState<TipoMovimentacao>("ENTRADA");
  const [quantidade, setQuantidade] = useState("");
  const [observacao, setObservacao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const fracionado = isFracionado(produto.unidade);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const qtd = parseDecimal(quantidade);
    if (Number.isNaN(qtd) || qtd < 0 || (tipo !== "AJUSTE" && qtd === 0)) {
      return setMsg({ kind: "error", text: "Quantidade inválida." });
    }
    if (!fracionado && !Number.isInteger(qtd)) {
      return setMsg({ kind: "error", text: `Produto em ${produto.unidade}: use quantidade inteira.` });
    }
    setSalvando(true);
    try {
      const { error } = await createClient().rpc("movimentar_estoque", {
        p_produto_id: produto.id,
        p_tipo: tipo,
        p_quantidade: qtd,
        p_origem: "MANUAL",
        p_observacao: observacao.trim() || null,
      });
      if (error) throw error;
      setQuantidade("");
      setObservacao("");
      setMsg({ kind: "success", text: "Estoque atualizado." });
      router.refresh();
    } catch (err) {
      setMsg({ kind: "error", text: errorMessage(err) });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Card>
      <form onSubmit={enviar} className="space-y-3">
        <h2 className="text-lg font-bold">Movimentar estoque</h2>
        <div className="grid grid-cols-3 gap-2">
          {TIPOS.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              onClick={() => setTipo(value)}
              className={cn(
                "flex h-16 flex-col items-center justify-center gap-0.5 rounded-xl text-sm font-semibold ring-1",
                tipo === value ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-700 ring-slate-300",
              )}
            >
              <Icon className="size-6" />
              {label}
            </button>
          ))}
        </div>
        <Field
          label={tipo === "AJUSTE" ? `Saldo contado na prateleira (${produto.unidade})` : `Quantidade (${produto.unidade})`}
        >
          <input
            value={quantidade}
            onChange={(e) => setQuantidade(e.target.value)}
            inputMode={fracionado ? "decimal" : "numeric"}
            placeholder={fracionado ? "0,000" : "0"}
            className={cn(inputClass, "text-xl font-bold")}
          />
        </Field>
        <Field label="Observação (opcional)">
          <input
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
            placeholder={tipo === "SAIDA" ? "Ex: perda, uso interno" : "Ex: compra sem nota"}
            className={inputClass}
          />
        </Field>
        {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
        <button type="submit" disabled={salvando} className={cn(btn.base, btn.dark, btn.lg, "w-full")}>
          {salvando && <Loader2 className="size-6 animate-spin" />}
          Confirmar {TIPOS.find((t) => t.value === tipo)?.label.toLowerCase()}
        </button>
      </form>
    </Card>
  );
}
