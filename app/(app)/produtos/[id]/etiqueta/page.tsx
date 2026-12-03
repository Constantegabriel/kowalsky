import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Produto } from "@/lib/types";
import { EtiquetaQr } from "@/components/etiqueta-qr";
import { Alert, PageHeader } from "@/components/ui";

export const metadata = { title: "Etiqueta" };

export default async function EtiquetaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ novo?: string }>;
}) {
  const [{ id }, { novo }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const { data } = await supabase.from("produtos").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();

  return (
    <>
      <PageHeader title="Etiqueta QR" back={`/produtos/${id}`} />
      <main className="mx-auto max-w-2xl space-y-4 p-4 print:max-w-none print:p-0">
        {novo && (
          <div className="no-print">
            <Alert kind="success">Produto cadastrado! Imprima a etiqueta e cole na gaveta/prateleira.</Alert>
          </div>
        )}
        <EtiquetaQr produto={data as Produto} />
      </main>
    </>
  );
}
