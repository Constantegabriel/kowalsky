import Link from "next/link";
import { ChevronLeft } from "lucide-react";

export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

export const btn = {
  base: "inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100",
  primary: "bg-brand-500 text-black shadow-sm active:bg-brand-600",
  secondary: "bg-white text-neutral-800 ring-1 ring-neutral-200 active:bg-neutral-100",
  dark: "bg-black text-white active:bg-neutral-800",
  danger: "bg-red-600 text-white active:bg-red-700",
  lg: "h-14 px-5 text-lg",
  md: "h-12 px-4 text-base",
};

export const inputClass =
  "h-14 w-full rounded-xl border border-neutral-300 bg-white px-4 text-lg outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-200 disabled:bg-neutral-100";

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-sm font-semibold text-neutral-700">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-sm text-neutral-500">{hint}</span> : null}
    </label>
  );
}

export function PageHeader({
  title,
  back,
  action,
  logo,
}: {
  title: string;
  logo?: boolean;
  back?: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="pt-safe no-print sticky top-0 z-30 bg-black text-white">
      <div className="mx-auto flex h-16 max-w-2xl items-center gap-2 px-3">
        {back ? (
          <Link href={back} className="grid size-12 place-items-center rounded-full active:bg-white/15" aria-label="Voltar">
            <ChevronLeft className="size-7" />
          </Link>
        ) : (
          <span className="w-1" />
        )}
        {logo ? (
          <div className="flex-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-horizontal.png" alt={title} className="h-11 w-auto" />
          </div>
        ) : (
          <h1 className="flex-1 truncate text-xl font-bold">{title}</h1>
        )}
        {action}
      </div>
    </header>
  );
}

export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <section className={cn("rounded-2xl bg-white p-4 shadow-sm ring-1 ring-neutral-200", className)}>{children}</section>;
}

export function Alert({ kind = "error", children }: { kind?: "error" | "success" | "info"; children: React.ReactNode }) {
  const styles = {
    error: "bg-red-50 text-red-800 ring-red-200",
    success: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    info: "bg-sky-50 text-sky-800 ring-sky-200",
  }[kind];
  return <div className={cn("rounded-xl p-3 text-base ring-1", styles)}>{children}</div>;
}

/** Painel que sobe da parte de baixo da tela (estilo app nativo). */
export function Sheet({
  title,
  onClose,
  children,
}: {
  title: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-[55] flex flex-col justify-end" role="dialog" aria-modal="true">
      <button type="button" aria-label="Fechar" onClick={onClose} className="absolute inset-0 bg-black/60" />
      <div className="pb-safe relative mx-auto flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-3xl bg-neutral-100">
        <div className="flex items-center gap-2 border-b border-neutral-200 px-4 py-3">
          <div className="min-w-0 flex-1 text-lg font-bold">{title}</div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-11 place-items-center rounded-full bg-neutral-200 text-xl font-bold active:bg-neutral-300"
            aria-label="Fechar"
          >
            ×
          </button>
        </div>
        <div className="overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}
