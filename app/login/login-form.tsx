"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, LogIn } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Alert, btn, cn, Field, inputClass } from "@/components/ui";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setCarregando(true);
    try {
      const { error } = await createClient().auth.signInWithPassword({ email: email.trim(), password: senha });
      if (error) throw error;
      const next = params.get("next");
      router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErro(/Invalid login/i.test(msg) ? "E-mail ou senha incorretos." : msg);
      setCarregando(false);
    }
  }

  return (
    <form onSubmit={entrar} className="space-y-4 rounded-3xl bg-white p-5 shadow-xl">
      {erro && <Alert>{erro}</Alert>}
      <Field label="E-mail">
        <input
          type="email"
          required
          autoComplete="username"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={inputClass}
        />
      </Field>
      <Field label="Senha">
        <input
          type="password"
          required
          autoComplete="current-password"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          className={inputClass}
        />
      </Field>
      <button type="submit" disabled={carregando} className={cn(btn.base, btn.primary, btn.lg, "w-full")}>
        {carregando ? <Loader2 className="size-6 animate-spin" /> : <LogIn className="size-6" />}
        Entrar
      </button>
    </form>
  );
}
