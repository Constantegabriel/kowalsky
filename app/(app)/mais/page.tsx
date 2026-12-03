import Link from "next/link";
import { ChevronRight, FileInput, Package, Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Card, PageHeader } from "@/components/ui";
import { LogoutButton } from "./logout-button";

export const metadata = { title: "Mais" };

export default async function MaisPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <>
      <PageHeader title="Mais" />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <Card>
          <p className="text-sm text-neutral-500">Conectado como</p>
          <p className="truncate text-lg font-semibold">{user?.email ?? "—"}</p>
        </Card>
        <Card className="p-0">
          <ul className="divide-y divide-neutral-100">
            {[
              { href: "/entrada", label: "Entrada de NF-e (XML)", icon: FileInput },
              { href: "/financeiro", label: "Financeiro e vendas", icon: Wallet },
              { href: "/produtos", label: "Produtos e estoque", icon: Package },
            ].map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <Link href={href} className="flex items-center gap-3 p-4 text-base font-semibold active:bg-neutral-50">
                  <span className="grid size-10 place-items-center rounded-xl bg-black">
                    <Icon className="size-5 text-brand-500" />
                  </span>
                  <span className="flex-1">{label}</span>
                  <ChevronRight className="size-5 text-neutral-400" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        <LogoutButton />
        <p className="text-center text-xs text-neutral-400">Kowalsky · v0.1</p>
      </main>
    </>
  );
}
