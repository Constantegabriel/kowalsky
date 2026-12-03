import { FileInput } from "lucide-react";
import { Card, PageHeader } from "@/components/ui";

export const metadata = { title: "Entrada de NF-e" };

export default function EntradaPage() {
  return (
    <>
      <PageHeader title="Entrada de NF-e" />
      <main className="mx-auto max-w-2xl p-4">
        <Card className="py-10 text-center">
          <FileInput className="mx-auto mb-3 size-12 text-brand-700" />
          <h2 className="text-xl font-bold">Importador de XML em construção</h2>
          <p className="mt-1 text-neutral-500">
            Próxima etapa: upload do XML da NF-e, soma ao estoque, atualização do custo e pré-cadastro dos itens novos.
          </p>
        </Card>
      </main>
    </>
  );
}
