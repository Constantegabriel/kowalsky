import { ProdutoForm } from "@/components/produto-form";
import { Alert, PageHeader } from "@/components/ui";

export const metadata = { title: "Novo produto" };

export default async function NovoProdutoPage({ searchParams }: { searchParams: Promise<{ codigo?: string }> }) {
  const { codigo } = await searchParams;
  return (
    <>
      <PageHeader title="Novo produto" back="/produtos" />
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        {codigo && <Alert kind="info">Código {codigo} não cadastrado. Preencha os dados para cadastrar.</Alert>}
        <ProdutoForm codigoInicial={codigo} />
      </main>
    </>
  );
}
