import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <main className="pt-safe pb-safe flex min-h-dvh flex-col justify-center bg-black px-5">
      <div className="mx-auto w-full max-w-sm">
        <div className="mb-8 text-center text-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-horizontal.png" alt="Kowalsky Ferragens e Utilidades" className="mx-auto mb-2 w-72 max-w-full" />
          <p className="text-neutral-400">Estoque & Caixa</p>
        </div>
        <Suspense>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
