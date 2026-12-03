import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <main className="pt-safe pb-safe flex min-h-dvh flex-col justify-center bg-slate-900 px-5">
      <div className="mx-auto w-full max-w-sm">
        <div className="mb-8 text-center text-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" className="mx-auto mb-4 size-20 rounded-3xl" />
          <h1 className="text-3xl font-bold">Kowalsky</h1>
          <p className="mt-1 text-slate-300">Estoque & Caixa da loja</p>
        </div>
        <Suspense>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
