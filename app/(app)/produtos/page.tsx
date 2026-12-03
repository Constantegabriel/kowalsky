"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Plus, ScanLine, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { errorMessage, formatBRL, formatQtd, num } from "@/lib/format";
import type { Produto } from "@/lib/types";
import { BarcodeScanner } from "@/components/barcode-scanner";
import { Alert, btn, cn, inputClass, PageHeader } from "@/components/ui";

type Filtro = "ativos" | "baixo" | "inativos";

export default function ProdutosPage() {
  const router = useRouter();
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("ativos");
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [scanner, setScanner] = useState(false);

  const carregar = useCallback(async (termo: string, f: Filtro) => {
    setCarregando(true);
    setErro(null);
    try {
      let q = createClient()
        .from("produtos")
        .select("*")
        .eq("ativo", f !== "inativos")
        .order("nome")
        .limit(200);
      const t = termo.trim().replace(/[%,()]/g, " ");
      if (t) q = q.or(`nome.ilike.%${t}%,codigo.ilike.%${t}%,localizacao.ilike.%${t}%`);
      const { data, error } = await q;
      if (error) throw error;
      let lista = (data ?? []) as Produto[];
      if (f === "baixo") lista = lista.filter((p) => num(p.estoque) <= num(p.estoque_minimo));
      setProdutos(lista);
    } catch (e) {
      setErro(errorMessage(e));
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void carregar(busca, filtro), 250);
    return () => clearTimeout(t);
  }, [busca, filtro, carregar]);

  async function aoBipar(codigo: string) {
    setScanner(false);
    const { data } = await createClient().from("produtos").select("id").eq("codigo", codigo).maybeSingle();
    if (data) router.push(`/produtos/${(data as { id: string }).id}`);
    else router.push(`/produtos/novo?codigo=${encodeURIComponent(codigo)}`);
  }

  return (
    <>
      <PageHeader
        title="Produtos"
        action={
          <Link href="/produtos/novo" className="grid size-12 place-items-center rounded-full bg-brand-500 text-black active:bg-brand-600" aria-label="Novo produto">
            <Plus className="size-7" />
          </Link>
        }
      />
      <main className="mx-auto max-w-2xl space-y-3 p-4">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -tranneutral-y-1/2 text-neutral-400" />
            <input
              type="search"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Nome, código ou local"
              className={cn(inputClass, "pl-11")}
            />
          </div>
          <button
            type="button"
            onClick={() => setScanner(true)}
            className={cn(btn.base, btn.dark, "h-14 w-14 shrink-0")}
            aria-label="Buscar pela câmera"
          >
            <ScanLine className="size-7" />
          </button>
        </div>

        <div className="flex gap-2">
          {(
            [
              ["ativos", "Ativos"],
              ["baixo", "Estoque baixo"],
              ["inativos", "Inativos"],
            ] as [Filtro, string][]
          ).map(([v, l]) => (
            <button
              key={v}
              type="button"
              onClick={() => setFiltro(v)}
              className={cn(
                "h-10 rounded-full px-4 text-sm font-semibold",
                filtro === v ? "bg-black text-brand-500" : "bg-white text-neutral-600 ring-1 ring-neutral-200",
              )}
            >
              {l}
            </button>
          ))}
        </div>

        {erro && <Alert>{erro}</Alert>}

        {carregando && produtos.length === 0 ? (
          <div className="grid place-items-center py-12 text-neutral-400">
            <Loader2 className="size-8 animate-spin" />
          </div>
        ) : produtos.length === 0 ? (
          <div className="py-12 text-center text-neutral-500">
            <p>Nenhum produto encontrado.</p>
            <Link href="/produtos/novo" className={cn(btn.base, btn.primary, btn.md, "mt-4")}>
              <Plus className="size-5" /> Cadastrar produto
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-neutral-100 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-neutral-200">
            {produtos.map((p) => {
              const baixo = num(p.estoque) <= num(p.estoque_minimo);
              return (
                <li key={p.id}>
                  <Link href={`/produtos/${p.id}`} className="flex items-center gap-3 p-4 active:bg-neutral-50">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-base font-semibold">{p.nome}</p>
                      <p className="truncate text-sm text-neutral-500">
                        <span className="font-mono">{p.codigo}</span>
                        {p.localizacao ? ` · ${p.localizacao}` : ""}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-bold">{formatBRL(p.preco_venda)}</p>
                      <p className={cn("text-sm font-semibold", baixo ? "text-red-600" : "text-neutral-500")}>
                        {formatQtd(p.estoque, p.unidade)}
                      </p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>

      {scanner && <BarcodeScanner title="Buscar produto" onDetected={aoBipar} onClose={() => setScanner(false)} />}
    </>
  );
}
