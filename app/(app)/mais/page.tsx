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
        <LogoutButton />
        <p className="text-center text-xs text-neutral-400">Kowalsky · v0.1</p>
      </main>
    </>
  );
}
