import { PageHeader } from "@/components/ui";
import { Financeiro } from "./financeiro";

export const metadata = { title: "Financeiro" };

export default function FinanceiroPage() {
  return (
    <>
      <PageHeader title="Financeiro" />
      <Financeiro />
    </>
  );
}
