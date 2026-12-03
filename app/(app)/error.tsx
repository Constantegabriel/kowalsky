"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import { btn, Card, cn } from "@/components/ui";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto max-w-2xl p-4 pt-10">
      <Card className="space-y-4 text-center">
        <TriangleAlert className="mx-auto size-12 text-red-500" />
        <h1 className="text-xl font-bold">Algo deu errado</h1>
        <p className="text-neutral-600">
          {error.digest
            ? "Não foi possível carregar os dados do servidor. Verifique a internet e a configuração do Supabase."
            : error.message || "Erro ao carregar a página."}
        </p>
        <button type="button" onClick={reset} className={cn(btn.base, btn.primary, btn.lg, "w-full")}>
          <RotateCcw className="size-6" /> Tentar novamente
        </button>
      </Card>
    </main>
  );
}
