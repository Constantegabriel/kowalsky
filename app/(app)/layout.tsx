import { BottomNav } from "@/components/bottom-nav";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {!isSupabaseConfigured && (
        <div className="no-print bg-amber-400 px-4 py-2 text-center text-sm font-semibold text-amber-950">
          Supabase não configurado — defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY.
        </div>
      )}
      <div className="pb-28">{children}</div>
      <BottomNav />
    </>
  );
}
