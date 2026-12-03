"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, Minus, PackageOpen, Plus, ScanLine, Search, ShoppingCart, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { errorMessage, formatBRL, formatQtd, num } from "@/lib/format";
import { isFracionado, labelPagamento, type Produto, type Venda } from "@/lib/types";
import { BarcodeScanner } from "../barcode-scanner";
import { Alert, btn, cn, inputClass } from "../ui";
import { AvulsoModal } from "./avulso-modal";
import { CheckoutSheet } from "./checkout-sheet";
import { QuantidadeModal } from "./quantidade-modal";
import { arred2, subtotalItem, type ItemCarrinho } from "./tipos";

const STORAGE_KEY = "kowalsky:carrinho";

function lerCarrinho(): ItemCarrinho[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ItemCarrinho[]) : [];
  } catch {
    return [];
  }
}

function paraItem(p: Produto): ItemCarrinho {
  return {
    key: p.id,
    produto_id: p.id,
    codigo: p.codigo,
    nome: p.nome,
    unidade: p.unidade,
    preco_unitario: num(p.preco_venda),
    preco_custo: num(p.preco_custo),
    quantidade: 1,
    estoque: num(p.estoque),
  };
}

export function Pdv() {
  const [carrinho, setCarrinho] = useState<ItemCarrinho[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [busca, setBusca] = useState("");
  const [resultados, setResultados] = useState<Produto[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [scanner, setScanner] = useState(false);
  const [modal, setModal] = useState<{ item: ItemCarrinho; novo: boolean } | null>(null);
  const [avulso, setAvulso] = useState(false);
  const [checkout, setCheckout] = useState(false);
  const [concluida, setConcluida] = useState<Venda | null>(null);
  const [aviso, setAviso] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const cacheCodigo = useRef(new Map<string, Produto>());
  const buscaRef = useRef<HTMLInputElement>(null);

  // carrinho sobrevive a recarregar a página / fechar o app
  useEffect(() => {
    setCarrinho(lerCarrinho());
    setCarregado(true);
  }, []);
  useEffect(() => {
    if (!carregado) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(carrinho));
    } catch {
      /* armazenamento indisponível */
    }
  }, [carrinho, carregado]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 2500);
    return () => clearTimeout(t);
  }, [aviso]);

  // busca por nome / código / local
  useEffect(() => {
    const termo = busca.trim().replace(/[%,()]/g, " ");
    if (termo.length < 2) {
      setResultados([]);
      return;
    }
    let ativo = true;
    setBuscando(true);
    const t = setTimeout(async () => {
      const { data, error } = await createClient()
        .from("produtos")
        .select("*")
        .eq("ativo", true)
        .or(`nome.ilike.%${termo}%,codigo.ilike.%${termo}%,localizacao.ilike.%${termo}%`)
        .order("nome")
        .limit(25);
      if (!ativo) return;
      setBuscando(false);
      if (error) setAviso({ kind: "error", text: errorMessage(error) });
      else setResultados((data ?? []) as Produto[]);
    }, 250);
    return () => {
      ativo = false;
      clearTimeout(t);
    };
  }, [busca]);

  const adicionar = useCallback((p: Produto) => {
    const item = paraItem(p);
    if (isFracionado(p.unidade)) {
      setScanner(false);
      setModal({ item, novo: true });
      return;
    }
    setCarrinho((c) => {
      const existe = c.find((i) => i.key === item.key);
      if (existe) return c.map((i) => (i.key === item.key ? { ...i, quantidade: i.quantidade + 1 } : i));
      return [...c, item];
    });
    setAviso({ kind: "success", text: `+1 ${p.nome}` });
  }, []);

  const buscarPorCodigo = useCallback(async (codigo: string): Promise<Produto | null> => {
    const c = codigo.trim().toUpperCase();
    const cache = cacheCodigo.current.get(c);
    if (cache) return cache;
    const { data } = await createClient().from("produtos").select("*").eq("codigo", c).eq("ativo", true).maybeSingle();
    const p = (data as Produto | null) ?? null;
    if (p) cacheCodigo.current.set(c, p);
    return p;
  }, []);

  const aoBipar = useCallback(
    async (codigo: string) => {
      const p = await buscarPorCodigo(codigo);
      if (p) adicionar(p);
      else setAviso({ kind: "error", text: `Código ${codigo} não cadastrado` });
    },
    [adicionar, buscarPorCodigo],
  );

  // Enter na busca: leitor de código USB/Bluetooth "digita" o código e aperta Enter
  async function aoEnviarBusca(e: React.FormEvent) {
    e.preventDefault();
    const termo = busca.trim();
    if (!termo) return;
    const p = await buscarPorCodigo(termo);
    if (p) {
      adicionar(p);
      setBusca("");
    } else if (resultados.length === 1) {
      adicionar(resultados[0]);
      setBusca("");
    }
  }

  function escolher(p: Produto) {
    adicionar(p);
    setBusca("");
    setResultados([]);
  }

  function alterarQtd(item: ItemCarrinho, delta: number) {
    setCarrinho((c) =>
      c.flatMap((i) => {
        if (i.key !== item.key) return [i];
        const q = i.quantidade + delta;
        return q > 0 ? [{ ...i, quantidade: q }] : [];
      }),
    );
  }

  function confirmarModal(quantidade: number, preco: number) {
    if (!modal) return;
    const { item, novo } = modal;
    setCarrinho((c) => {
      const existe = c.find((i) => i.key === item.key);
      if (existe && novo && isFracionado(item.unidade)) {
        // mesmo produto fracionado bipado de novo: soma a metragem
        return c.map((i) => (i.key === item.key ? { ...i, quantidade: i.quantidade + quantidade, preco_unitario: preco } : i));
      }
      if (existe) return c.map((i) => (i.key === item.key ? { ...i, quantidade, preco_unitario: preco } : i));
      return [...c, { ...item, quantidade, preco_unitario: preco }];
    });
    setModal(null);
  }

  function adicionarAvulso(nome: string, quantidade: number, preco: number) {
    setCarrinho((c) => [
      ...c,
      {
        key: `avulso-${Date.now()}`,
        produto_id: null,
        codigo: "AVULSO",
        nome,
        unidade: "UN",
        preco_unitario: preco,
        preco_custo: 0,
        quantidade,
        estoque: null,
      },
    ]);
    setAvulso(false);
  }

  function limpar() {
    if (carrinho.length && confirm("Limpar todos os itens do carrinho?")) setCarrinho([]);
  }

  function aoFinalizar(venda: Venda) {
    setCheckout(false);
    setCarrinho([]);
    cacheCodigo.current.clear(); // estoques mudaram
    setConcluida(venda);
  }

  const total = arred2(carrinho.reduce((s, i) => s + subtotalItem(i), 0));

  if (concluida) {
    return (
      <main className="mx-auto max-w-2xl p-4">
        <div className="space-y-4 rounded-3xl bg-black p-6 text-center text-white">
          <CheckCircle2 className="mx-auto size-16 text-brand-500" />
          <div>
            <p className="text-neutral-400">Venda #{concluida.numero} concluída</p>
            <p className="text-5xl font-black text-brand-500">{formatBRL(concluida.total)}</p>
            <p className="mt-1 text-neutral-300">{labelPagamento(concluida.forma_pagamento)}</p>
          </div>
          {num(concluida.troco) > 0 && (
            <div className="rounded-2xl bg-white p-4 text-black">
              <p className="text-sm font-semibold text-neutral-500">TROCO</p>
              <p className="text-4xl font-black">{formatBRL(concluida.troco)}</p>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setConcluida(null);
              setTimeout(() => buscaRef.current?.focus(), 50);
            }}
            className={cn(btn.base, btn.primary, "h-16 w-full text-xl")}
          >
            <ShoppingCart className="size-7" /> Nova venda
          </button>
        </div>
      </main>
    );
  }

  return (
    <>
      <main className="mx-auto max-w-2xl space-y-3 p-4 pb-40">
        <form onSubmit={aoEnviarBusca} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-neutral-400" />
            <input
              ref={buscaRef}
              type="search"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar produto ou código"
              enterKeyHint="search"
              autoComplete="off"
              className={cn(inputClass, "pl-11")}
            />
          </div>
          <button
            type="button"
            onClick={() => setScanner(true)}
            className={cn(btn.base, btn.primary, "h-14 w-16 shrink-0")}
            aria-label="Bipar com a câmera"
          >
            <ScanLine className="size-7" />
          </button>
        </form>

        {busca.trim().length >= 2 && (
          <div className="overflow-hidden rounded-2xl bg-white shadow-lg ring-1 ring-neutral-200">
            {buscando && resultados.length === 0 ? (
              <div className="grid place-items-center p-6 text-neutral-400">
                <Loader2 className="size-6 animate-spin" />
              </div>
            ) : resultados.length === 0 ? (
              <p className="p-4 text-neutral-500">Nenhum produto encontrado. Use “Item avulso” para vender sem cadastro.</p>
            ) : (
              <ul className="max-h-[50dvh] divide-y divide-neutral-100 overflow-y-auto">
                {resultados.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => escolher(p)} className="flex w-full items-center gap-3 p-3 text-left active:bg-neutral-100">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{p.nome}</p>
                        <p className="truncate text-sm text-neutral-500">
                          <span className="font-mono">{p.codigo}</span> ·{" "}
                          <span className={num(p.estoque) <= 0 ? "font-semibold text-red-600" : ""}>
                            {formatQtd(p.estoque, p.unidade)}
                          </span>
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold">{formatBRL(p.preco_venda)}</p>
                        <p className="text-xs text-neutral-500">/{p.unidade}</p>
                      </div>
                      <Plus className="size-6 shrink-0 text-neutral-400" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setAvulso(true)} className={cn(btn.base, btn.secondary, btn.md)}>
            <PackageOpen className="size-5" /> Item avulso
          </button>
          <button type="button" onClick={limpar} disabled={!carrinho.length} className={cn(btn.base, btn.secondary, btn.md)}>
            <Trash2 className="size-5" /> Limpar
          </button>
        </div>

        {aviso && <Alert kind={aviso.kind}>{aviso.text}</Alert>}

        {carrinho.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-neutral-300 p-8 text-center text-neutral-500">
            <ShoppingCart className="mx-auto mb-2 size-10" />
            <p className="font-semibold">Carrinho vazio</p>
            <p className="text-sm">Busque pelo nome, bipe o código ou adicione um item avulso.</p>
          </div>
        ) : (
          <ul className="divide-y divide-neutral-100 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-neutral-200">
            {carrinho.map((i) => {
              const fracionado = isFracionado(i.unidade);
              const semEstoque = i.estoque !== null && i.quantidade > i.estoque;
              return (
                <li key={i.key} className="p-3">
                  <button type="button" onClick={() => setModal({ item: i, novo: false })} className="block w-full text-left">
                    <p className="font-semibold leading-tight">{i.nome}</p>
                    <p className="text-sm text-neutral-500">
                      {formatBRL(i.preco_unitario)} / {i.unidade}
                      {!i.produto_id && " · avulso"}
                      {semEstoque && <span className="font-semibold text-red-600"> · estoque: {formatQtd(i.estoque, i.unidade)}</span>}
                    </p>
                  </button>
                  <div className="mt-2 flex items-center gap-2">
                    {fracionado ? (
                      <button
                        type="button"
                        onClick={() => setModal({ item: i, novo: false })}
                        className="h-11 rounded-xl bg-neutral-100 px-4 font-bold ring-1 ring-neutral-300"
                      >
                        {formatQtd(i.quantidade, i.unidade)}
                      </button>
                    ) : (
                      <div className="flex items-center rounded-xl bg-neutral-100 ring-1 ring-neutral-300">
                        <button type="button" onClick={() => alterarQtd(i, -1)} className="grid size-11 place-items-center" aria-label="Diminuir">
                          {i.quantidade <= 1 ? <X className="size-5 text-red-600" /> : <Minus className="size-5" />}
                        </button>
                        <span className="min-w-10 text-center text-lg font-bold">{i.quantidade}</span>
                        <button type="button" onClick={() => alterarQtd(i, 1)} className="grid size-11 place-items-center" aria-label="Aumentar">
                          <Plus className="size-5" />
                        </button>
                      </div>
                    )}
                    <span className="flex-1 text-right text-lg font-bold">{formatBRL(subtotalItem(i))}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </main>

      {/* Barra de total fixa logo acima da navegação */}
      <div className="no-print fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 border-t border-neutral-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3">
          <div className="flex-1">
            <p className="text-sm text-neutral-500">
              Total · {carrinho.length} {carrinho.length === 1 ? "item" : "itens"}
            </p>
            <p className="text-3xl leading-none font-black">{formatBRL(total)}</p>
          </div>
          <button
            type="button"
            disabled={!carrinho.length}
            onClick={() => setCheckout(true)}
            className={cn(btn.base, btn.primary, "h-14 px-6 text-lg")}
          >
            Finalizar
          </button>
        </div>
      </div>

      {scanner && (
        <BarcodeScanner continuous title="Bipar produtos" onDetected={(c) => void aoBipar(c)} onClose={() => setScanner(false)} />
      )}
      {aviso && scanner && (
        <div
          className={cn(
            "pt-safe fixed inset-x-4 top-20 z-[60] rounded-2xl p-3 text-center text-lg font-semibold text-white",
            aviso.kind === "error" ? "bg-red-600" : "bg-emerald-600",
          )}
        >
          {aviso.text}
        </div>
      )}
      {modal && (
        <QuantidadeModal
          item={modal.item}
          novo={modal.novo}
          onConfirm={confirmarModal}
          onRemove={() => {
            setCarrinho((c) => c.filter((i) => i.key !== modal.item.key));
            setModal(null);
          }}
          onClose={() => setModal(null)}
        />
      )}
      {avulso && <AvulsoModal onConfirm={adicionarAvulso} onClose={() => setAvulso(false)} />}
      {checkout && <CheckoutSheet itens={carrinho} onFinalizado={aoFinalizar} onClose={() => setCheckout(false)} />}
    </>
  );
}
