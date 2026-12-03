import Link from "next/link";
import { notFound } from "next/navigation";
import { QrCode } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, formatQtd, num } from "@/lib/format";
import type { Movimentacao, Produto } from "@/lib/types";
import { ProdutoForm } from "@/components/produto-form";
import { MovimentarEstoque } from "@/components/movimentar-estoque";
import { btn, Card, cn, PageHeader } from "@/components/ui";

export const metadata = { title: "Produto" };

const ORIGEM: Record<string, string> = {
  CADASTRO: "Cadastro",
  MANUAL: "Manual",
  NFE: "NF-e",
  VENDA: "Venda",
  CANCELAMENTO: "Cancelamento",
};

export default async function ProdutoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const [{ data: prod }, { data: movs }] = await Promise.all([
    supabase.from("produtos").select("*").eq("id", id).maybeSingle(),
    supabase.from("movimentacoes").select("*").eq("produto_id", id).order("created_at", { ascending: false }).limit(15),
  ]);
  if (!prod) notFound();
  const produto = prod as Produto;
  const movimentacoes = (movs ?? []) as Movimentacao[];
  const baixo = num(produto.estoque) <= num(produto.estoque_minimo);

  return (
    <>
      <PageHeader
        title={produto.nome}
        back="/produtos"
        action={
          <Link
            href={`/produtos/${produto.id}/etiqueta`}
            className="grid size-12 place-items-center rounded-full active:bg-white/15"
            aria-label="Etiqueta QR"
          >
            <QrCode className="size-7" />
          </Link>
        }
      />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <Card className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-sm text-neutral-500">Em estoque</p>
            <p className={cn("text-2xl font-bold", baixo && "text-red-600")}>{formatQtd(produto.estoque, produto.unidade)}</p>
            <p className="text-xs text-neutral-500">mínimo {formatQtd(produto.estoque_minimo, produto.unidade)}</p>
          </div>
          <div className="text-right">
            <p className="text-sm text-neutral-500">Preço / {produto.unidade}</p>
            <p className="text-2xl font-bold">{formatBRL(produto.preco_venda)}</p>
            <p className="text-xs text-neutral-500">custo {formatBRL(produto.preco_custo)}</p>
          </div>
        </Card>

        <MovimentarEstoque produto={produto} />

        <Link href={`/produtos/${produto.id}/etiqueta`} className={cn(btn.base, btn.secondary, btn.lg, "w-full")}>
          <QrCode className="size-6" /> Imprimir etiqueta QR
        </Link>

        <h2 className="px-1 pt-2 text-lg font-bold">Editar cadastro</h2>
        <ProdutoForm produto={produto} />

        <Card className="p-0">
          <h2 className="border-b border-neutral-100 p-4 text-lg font-bold">Histórico de movimentações</h2>
          {movimentacoes.length === 0 ? (
            <p className="p-4 text-neutral-500">Sem movimentações.</p>
          ) : (
            <ul className="divide-y divide-neutral-100">
              {movimentacoes.map((m) => {
                const qtd = num(m.quantidade);
                const positivo = m.tipo === "ENTRADA" || (m.tipo === "AJUSTE" && qtd >= 0);
                return (
                  <li key={m.id} className="flex items-center gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">
                        {m.tipo === "AJUSTE" ? "Ajuste" : m.tipo === "ENTRADA" ? "Entrada" : "Saída"} · {ORIGEM[m.origem] ?? m.origem}
                      </p>
                      <p className="truncate text-sm text-neutral-500">
                        {new Date(m.created_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                        {m.observacao ? ` · ${m.observacao}` : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className={cn("font-bold", positivo ? "text-emerald-600" : "text-red-600")}>
                        {positivo ? "+" : "−"}
                        {formatQtd(Math.abs(qtd), produto.unidade)}
                      </p>
                      <p className="text-xs text-neutral-500">saldo {formatQtd(m.estoque_posterior, produto.unidade)}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </main>
    </>
  );
}
