"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Ban, ChevronDown, Loader2, Receipt } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { errorMessage, formatBRL, formatQtd, num } from "@/lib/format";
import { labelPagamento, type ResumoFinanceiro, type ResumoEstoque, type Venda } from "@/lib/types";
import { Alert, btn, Card, cn } from "@/components/ui";

type Periodo = "hoje" | "ontem" | "7d" | "30d" | "mes" | "mes_passado";

const PERIODOS: [Periodo, string][] = [
  ["hoje", "Hoje"],
  ["ontem", "Ontem"],
  ["7d", "7 dias"],
  ["30d", "30 dias"],
  ["mes", "Este mês"],
  ["mes_passado", "Mês passado"],
];

/** Intervalo [inicio, fim) no horário local do aparelho. */
function intervalo(p: Periodo): [Date, Date] {
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const d = (base: Date, dias: number) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + dias);
  switch (p) {
    case "hoje":
      return [hoje, d(hoje, 1)];
    case "ontem":
      return [d(hoje, -1), hoje];
    case "7d":
      return [d(hoje, -6), d(hoje, 1)];
    case "30d":
      return [d(hoje, -29), d(hoje, 1)];
    case "mes":
      return [new Date(hoje.getFullYear(), hoje.getMonth(), 1), d(hoje, 1)];
    case "mes_passado":
      return [new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1), new Date(hoje.getFullYear(), hoje.getMonth(), 1)];
  }
}

const isoDia = (dt: Date) =>
  `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
const diaCurto = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const pct = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

export function Financeiro() {
  const [periodo, setPeriodo] = useState<Periodo>("hoje");
  const [resumo, setResumo] = useState<ResumoFinanceiro | null>(null);
  const [estoque, setEstoque] = useState<Partial<ResumoEstoque>>({});
  const [vendas, setVendas] = useState<Venda[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async (p: Periodo) => {
    setCarregando(true);
    setErro(null);
    const [inicio, fim] = intervalo(p);
    const supabase = createClient();
    try {
      const [r, v, e] = await Promise.all([
        supabase.rpc("resumo_financeiro", { p_inicio: inicio.toISOString(), p_fim: fim.toISOString() }),
        supabase
          .from("vendas")
          .select("*, itens_venda(*)")
          .gte("created_at", inicio.toISOString())
          .lt("created_at", fim.toISOString())
          .order("created_at", { ascending: false })
          .limit(200),
        supabase.from("vw_resumo_estoque").select("*").maybeSingle(),
      ]);
      if (r.error) {
        if (/resumo_financeiro|schema cache|function/i.test(r.error.message)) {
          throw new Error(
            "A função do financeiro ainda não existe no banco. Rode o arquivo supabase/migrations/002_pdv_financeiro.sql no SQL Editor do Supabase.",
          );
        }
        throw r.error;
      }
      if (v.error) throw v.error;
      setResumo(r.data as ResumoFinanceiro);
      setVendas((v.data ?? []) as Venda[]);
      setEstoque((e.data ?? {}) as Partial<ResumoEstoque>);
    } catch (err) {
      setErro(errorMessage(err));
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar(periodo);
  }, [periodo, carregar]);

  const faturamento = num(resumo?.faturamento);
  const custo = num(resumo?.custo);
  const lucro = faturamento - custo;
  const margem = faturamento > 0 ? (lucro / faturamento) * 100 : 0;
  const qtd = num(resumo?.qtd_vendas);
  const ticket = qtd > 0 ? faturamento / qtd : 0;

  return (
    <main className="mx-auto max-w-2xl space-y-4 p-4">
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {PERIODOS.map(([v, l]) => (
          <button
            key={v}
            type="button"
            onClick={() => setPeriodo(v)}
            className={cn(
              "h-10 shrink-0 rounded-full px-4 text-sm font-semibold",
              periodo === v ? "bg-black text-brand-500" : "bg-white text-neutral-600 ring-1 ring-neutral-200",
            )}
          >
            {l}
          </button>
        ))}
      </div>

      {erro && <Alert>{erro}</Alert>}

      {carregando && !resumo ? (
        <div className="grid place-items-center py-16 text-neutral-400">
          <Loader2 className="size-8 animate-spin" />
        </div>
      ) : resumo ? (
        <div className={cn("space-y-4", carregando && "opacity-60")}>
          <div className="rounded-2xl bg-black p-5 text-white">
            <p className="text-sm text-neutral-400">Faturamento</p>
            <p className="text-4xl font-black text-brand-500">{formatBRL(faturamento)}</p>
            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-white/10 pt-3">
              <div>
                <p className="text-sm text-neutral-400">Lucro bruto</p>
                <p className={cn("text-2xl font-bold", lucro < 0 && "text-red-400")}>{formatBRL(lucro)}</p>
                <p className="text-xs text-neutral-400">margem {pct(margem)}</p>
              </div>
              <div>
                <p className="text-sm text-neutral-400">Custo das mercadorias</p>
                <p className="text-2xl font-bold">{formatBRL(custo)}</p>
                <p className="text-xs text-neutral-400">preço de custo dos itens vendidos</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Mini label="Vendas" value={String(qtd)} />
            <Mini label="Ticket médio" value={formatBRL(ticket)} />
            <Mini label="Descontos" value={formatBRL(resumo.descontos)} />
          </div>
          {num(resumo.qtd_canceladas) > 0 && (
            <p className="px-1 text-sm text-neutral-500">
              {resumo.qtd_canceladas} venda(s) cancelada(s) no período ({formatBRL(resumo.valor_cancelado)}), fora dos totais.
            </p>
          )}

          {periodo !== "hoje" && periodo !== "ontem" && <GraficoDias periodo={periodo} dias={resumo.por_dia} />}

          <Card>
            <h2 className="mb-3 text-lg font-bold">Por forma de pagamento</h2>
            {resumo.por_pagamento.length === 0 ? (
              <p className="text-neutral-500">Sem vendas no período.</p>
            ) : (
              <ul className="space-y-3">
                {resumo.por_pagamento.map((f) => {
                  const parte = faturamento > 0 ? (num(f.total) / faturamento) * 100 : 0;
                  return (
                    <li key={f.forma}>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-semibold">{labelPagamento(f.forma)}</span>
                        <span className="text-sm text-neutral-500">
                          {f.qtd} venda(s) · {pct(parte)}
                        </span>
                        <span className="font-bold">{formatBRL(f.total)}</span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-neutral-100">
                        <div className="h-full rounded-full bg-brand-700" style={{ width: `${parte}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card className="p-0">
            <h2 className="border-b border-neutral-100 p-4 text-lg font-bold">Mais vendidos</h2>
            {resumo.top_produtos.length === 0 ? (
              <p className="p-4 text-neutral-500">Sem vendas no período.</p>
            ) : (
              <ol className="divide-y divide-neutral-100">
                {resumo.top_produtos.map((p, idx) => (
                  <li key={`${p.nome}-${idx}`} className="flex items-center gap-3 p-4">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-black text-sm font-bold text-brand-500">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{p.nome}</p>
                      <p className="text-sm text-neutral-500">{formatQtd(p.quantidade, p.unidade)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">{formatBRL(p.total)}</p>
                      <p className="text-xs text-neutral-500">lucro {formatBRL(p.lucro)}</p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>

          <Card>
            <h2 className="mb-2 text-lg font-bold">Estoque atual</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-sm text-neutral-500">Valor a preço de custo</p>
                <p className="text-xl font-bold">{formatBRL(estoque.valor_custo_total)}</p>
              </div>
              <div>
                <p className="text-sm text-neutral-500">Valor a preço de venda</p>
                <p className="text-xl font-bold">{formatBRL(estoque.valor_venda_total)}</p>
              </div>
            </div>
            <p className="mt-2 text-sm text-neutral-500">
              Lucro potencial no estoque: <b>{formatBRL(num(estoque.valor_venda_total) - num(estoque.valor_custo_total))}</b>
            </p>
          </Card>

          <ListaVendas vendas={vendas} onAlterado={() => void carregar(periodo)} />
        </div>
      ) : null}
    </main>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-3">
      <p className="text-xs text-neutral-500">{label}</p>
      <p className="text-base leading-tight font-bold break-words">{value}</p>
    </Card>
  );
}

/** Gráfico de barras (uma série): faturamento por dia, com toque para ver o detalhe. */
function GraficoDias({ periodo, dias }: { periodo: Periodo; dias: ResumoFinanceiro["por_dia"] }) {
  const serie = useMemo(() => {
    const [inicio, fim] = intervalo(periodo);
    const mapa = new Map(dias.map((d) => [d.dia, d]));
    const out: { dia: string; total: number; lucro: number; qtd: number }[] = [];
    for (let d = new Date(inicio); d < fim; d.setDate(d.getDate() + 1)) {
      const k = isoDia(d);
      const v = mapa.get(k);
      out.push({ dia: k, total: num(v?.total), lucro: num(v?.lucro), qtd: num(v?.qtd) });
    }
    return out;
  }, [periodo, dias]);

  const [sel, setSel] = useState<number | null>(null);
  const [tabela, setTabela] = useState(false);
  const max = Math.max(...serie.map((s) => s.total), 0);
  const atual = serie[sel ?? serie.length - 1];

  return (
    <Card>
      <div className="mb-1 flex items-baseline justify-between">
        <h2 className="text-lg font-bold">Faturamento por dia</h2>
        <button type="button" onClick={() => setTabela((t) => !t)} className="text-sm font-semibold text-neutral-600 underline">
          {tabela ? "Ver gráfico" : "Ver tabela"}
        </button>
      </div>
      {atual && (
        <p className="mb-3 text-sm text-neutral-600">
          <b className="text-black">{diaCurto(atual.dia)}</b> · {formatBRL(atual.total)} · lucro {formatBRL(atual.lucro)} · {atual.qtd}{" "}
          venda(s)
        </p>
      )}

      {tabela ? (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-neutral-500">
              <th className="py-1 font-medium">Dia</th>
              <th className="py-1 text-right font-medium">Vendas</th>
              <th className="py-1 text-right font-medium">Faturamento</th>
              <th className="py-1 text-right font-medium">Lucro</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {serie.map((s) => (
              <tr key={s.dia}>
                <td className="py-1.5">{diaCurto(s.dia)}</td>
                <td className="py-1.5 text-right">{s.qtd}</td>
                <td className="py-1.5 text-right font-semibold">{formatBRL(s.total)}</td>
                <td className="py-1.5 text-right">{formatBRL(s.lucro)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : max === 0 ? (
        <p className="py-6 text-center text-neutral-500">Sem vendas no período.</p>
      ) : (
        <div>
          <div className="relative h-40">
            <div className="absolute inset-x-0 top-0 border-t border-dashed border-neutral-200" />
            <span className="absolute top-0 right-0 -translate-y-full bg-white pl-1 text-[11px] text-neutral-400">{formatBRL(max)}</span>
            <div className="absolute inset-0 flex items-end gap-[2px] border-b border-neutral-300">
              {serie.map((s, i) => (
                <button
                  key={s.dia}
                  type="button"
                  onClick={() => setSel(i)}
                  onMouseEnter={() => setSel(i)}
                  className="flex h-full min-w-0 flex-1 items-end"
                  aria-label={`${diaCurto(s.dia)}: ${formatBRL(s.total)}`}
                >
                  <span
                    className={cn("block w-full rounded-t-[4px]", (sel ?? serie.length - 1) === i ? "bg-black" : "bg-brand-700")}
                    style={{ height: s.total > 0 ? `max(${(s.total / max) * 100}%, 3px)` : 0 }}
                  />
                </button>
              ))}
            </div>
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-neutral-500">
            <span>{diaCurto(serie[0].dia)}</span>
            {serie.length > 2 && <span>{diaCurto(serie[Math.floor(serie.length / 2)].dia)}</span>}
            <span>{diaCurto(serie[serie.length - 1].dia)}</span>
          </div>
        </div>
      )}
    </Card>
  );
}

function ListaVendas({ vendas, onAlterado }: { vendas: Venda[]; onAlterado: () => void }) {
  const [aberta, setAberta] = useState<string | null>(null);
  const [cancelando, setCancelando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function cancelar(v: Venda) {
    const motivo = prompt(`Cancelar a venda #${v.numero} (${formatBRL(v.total)})?\nOs itens voltam para o estoque.\n\nMotivo:`);
    if (motivo === null) return;
    setCancelando(v.id);
    setErro(null);
    const { error } = await createClient().rpc("cancelar_venda", { p_venda_id: v.id, p_motivo: motivo.trim() || null });
    setCancelando(null);
    if (error) setErro(errorMessage(error));
    else onAlterado();
  }

  return (
    <Card className="p-0">
      <h2 className="flex items-center gap-2 border-b border-neutral-100 p-4 text-lg font-bold">
        <Receipt className="size-5" /> Vendas do período
      </h2>
      {erro && (
        <div className="p-4 pb-0">
          <Alert>{erro}</Alert>
        </div>
      )}
      {vendas.length === 0 ? (
        <p className="p-4 text-neutral-500">Nenhuma venda.</p>
      ) : (
        <ul className="divide-y divide-neutral-100">
          {vendas.map((v) => {
            const cancelada = v.status === "CANCELADA";
            const expandida = aberta === v.id;
            return (
              <li key={v.id}>
                <button
                  type="button"
                  onClick={() => setAberta(expandida ? null : v.id)}
                  className="flex w-full items-center gap-3 p-4 text-left active:bg-neutral-50"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      #{v.numero} · {labelPagamento(v.forma_pagamento)}
                      {cancelada && <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-xs font-bold text-red-700">CANCELADA</span>}
                    </p>
                    <p className="truncate text-sm text-neutral-500">
                      {new Date(v.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                      {v.cliente_nome ? ` · ${v.cliente_nome}` : ""}
                    </p>
                  </div>
                  <p className={cn("text-lg font-bold", cancelada && "text-neutral-400 line-through")}>{formatBRL(v.total)}</p>
                  <ChevronDown className={cn("size-5 text-neutral-400 transition", expandida && "rotate-180")} />
                </button>
                {expandida && (
                  <div className="space-y-2 bg-neutral-50 px-4 pt-2 pb-4">
                    <ul className="space-y-1 text-sm">
                      {(v.itens_venda ?? []).map((i) => (
                        <li key={i.id} className="flex justify-between gap-2">
                          <span className="min-w-0 truncate">
                            {formatQtd(i.quantidade, i.unidade)} × {i.nome}
                          </span>
                          <span className="shrink-0 font-semibold">{formatBRL(i.subtotal)}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="border-t border-neutral-200 pt-2 text-sm text-neutral-600">
                      {num(v.desconto) > 0 && <p>Desconto: {formatBRL(v.desconto)}</p>}
                      {v.valor_recebido !== null && (
                        <p>
                          Recebido {formatBRL(v.valor_recebido)} · troco {formatBRL(v.troco)}
                        </p>
                      )}
                      {v.observacao && <p>{v.observacao}</p>}
                    </div>
                    {!cancelada && (
                      <button
                        type="button"
                        disabled={cancelando === v.id}
                        onClick={() => void cancelar(v)}
                        className={cn(btn.base, "h-11 w-full bg-white text-red-700 ring-1 ring-red-200")}
                      >
                        {cancelando === v.id ? <Loader2 className="size-5 animate-spin" /> : <Ban className="size-5" />}
                        Cancelar venda
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
