import { ScanLine } from "lucide-react";
import { Card, PageHeader } from "@/components/ui";

export const metadata = { title: "Caixa" };

export default function PdvPage() {
  return (
    <>
      <PageHeader title="Frente de Caixa" />
      <main className="mx-auto max-w-2xl p-4">
        <Card className="py-10 text-center">
          <ScanLine className="mx-auto mb-3 size-12 text-brand-700" />
          <h2 className="text-xl font-bold">PDV em construção</h2>
          <p className="mt-1 text-neutral-500">
            Próxima etapa: bipar, carrinho, quantidade fracionada (MT/KG) e finalização com baixa no estoque.
          </p>
        </Card>
      </main>
    </>
  );
}
