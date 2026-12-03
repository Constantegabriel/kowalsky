import { Pdv } from "@/components/pdv/pdv";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Caixa" };

export default function PdvPage() {
  return (
    <>
      <PageHeader title="Caixa" />
      <Pdv />
    </>
  );
}
