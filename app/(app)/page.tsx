import Link from "next/link";
import { AlertTriangle, Boxes, CircleDollarSign, PackagePlus, ScanLine, ShoppingCart, TrendingUp, Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, formatQtd, num } from "@/lib/format";
import type { EstoqueBaixo, ResumoEstoque } from "@/lib/types";
import { Alert, btn, Card, cn, PageHeader } from "@/components/ui";

export default async function DashboardPage() {
  const supabase = await createClient();
  const [resumoRes, baixoRes, hojeRes] = await Promise.all([
    supabase.from("vw_resumo_estoque").select("*").maybeSingle(),
    supabase.from("vw_estoque_baixo").select("*").limit(50),
    supabase.from("vw_vendas_hoje").select("*").maybeSingle(),
  ]);

  const erro = resumoRes.error ?? baixoRes.error ?? hojeRes.error;
  const resumo = (resumoRes.data ?? {}) as Partial<ResumoEstoque>;
  const baixo = (baixoRes.data ?? []) as EstoqueBaixo[];
  const hoje = (hojeRes.data ?? {}) as { quantidade?: number; total?: number };
  const lucroPotencial = num(resumo.valor_venda_total) - num(resumo.valor_custo_total);

  return (
    <>
      <PageHeader title="Kowalsky" logo />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        {erro && (
          <Alert>
            Erro ao carregar dados: {erro.message}. Rodou o script <code>supabase/schema.sql</code>?
          </Alert>
        )}

        <Link href="/pdv" className={cn(btn.base, btn.primary, "h-20 w-full text-xl")}>
          <ScanLine className="size-8" /> Abrir caixa / Nova venda
        </Link>

        <div className="grid grid-cols-2 gap-3">
          <Stat icon={ShoppingCart} label="Vendas hoje" value={formatBRL(hoje.total)} sub={`${num(hoje.quantidade)} venda(s)`} />
          <Stat icon={Boxes} label="Produtos ativos" value={String(num(resumo.total_produtos))} sub={`${num(resumo.produtos_sem_estoque)} sem estoque`} />
          <Stat icon={CircleDollarSign} label="Estoque (custo)" value={formatBRL(resumo.valor_custo_total)} />
          <Stat icon={TrendingUp} label="Estoque (venda)" value={formatBRL(resumo.valor_venda_total)} sub={`Margem ${formatBRL(lucroPotencial)}`} />
        </div>

        <Card className="p-0">
          <div className="flex items-center gap-2 border-b border-neutral-100 p-4">
            <AlertTriangle className="size-6 text-amber-500" />
            <h2 className="flex-1 text-lg font-bold">Estoque mínimo</h2>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-bold text-amber-800">
              {num(resumo.produtos_abaixo_minimo)}
            </span>
          </div>
          {baixo.length === 0 ? (
            <p className="p-4 text-neutral-500">Nenhum produto abaixo do mínimo. 👍</p>
          ) : (
            <ul className="divide-y divide-neutral-100">
              {baixo.map((p) => (
                <li key={p.id}>
                  <Link href={`/produtos/${p.id}`} className="flex items-center gap-3 p-4 active:bg-neutral-50">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{p.nome}</p>
                      <p className="truncate text-sm text-neutral-500">
                        {p.codigo}
                        {p.localizacao ? ` · ${p.localizacao}` : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className={cn("font-bold", num(p.estoque) <= 0 ? "text-red-600" : "text-amber-600")}>
                        {formatQtd(p.estoque, p.unidade)}
                      </p>
                      <p className="text-xs text-neutral-500">mín. {formatQtd(p.estoque_minimo, p.unidade)}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <Link href="/financeiro" className={cn(btn.base, btn.dark, "h-14 px-3 text-base")}>
            <Wallet className="size-6" /> Financeiro
          </Link>
          <Link href="/produtos/novo" className={cn(btn.base, btn.secondary, "h-14 px-3 text-base")}>
            <PackagePlus className="size-6" /> Novo produto
          </Link>
        </div>
      </main>
    </>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  sub,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <Card>
      <span className="mb-2 grid size-10 place-items-center rounded-xl bg-black">
        <Icon className="size-5 text-brand-500" />
      </span>
      <p className="text-sm text-neutral-500">{label}</p>
      <p className="truncate text-xl font-bold">{value}</p>
      {sub ? <p className="truncate text-xs text-neutral-500">{sub}</p> : null}
    </Card>
  );
}
