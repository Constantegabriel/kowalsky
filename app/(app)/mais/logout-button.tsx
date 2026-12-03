"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { btn, cn } from "@/components/ui";

export function LogoutButton() {
  const router = useRouter();
  async function sair() {
    await createClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  }
  return (
    <button type="button" onClick={sair} className={cn(btn.base, btn.danger, btn.lg, "w-full")}>
      <LogOut className="size-6" /> Sair
    </button>
  );
}
