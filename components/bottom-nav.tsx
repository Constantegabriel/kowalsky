"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileInput, LayoutDashboard, Menu, Package, ScanLine } from "lucide-react";
import { cn } from "./ui";

const items = [
  { href: "/", label: "Início", icon: LayoutDashboard },
  { href: "/produtos", label: "Produtos", icon: Package },
  { href: "/pdv", label: "Caixa", icon: ScanLine, destaque: true },
  { href: "/entrada", label: "Entrada NF", icon: FileInput },
  { href: "/mais", label: "Mais", icon: Menu },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="pb-safe no-print fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur">
      <ul className="mx-auto grid h-18 max-w-2xl grid-cols-5">
        {items.map(({ href, label, icon: Icon, destaque }) => {
          const ativo = href === "/" ? pathname === "/" : pathname.startsWith(href);
          if (destaque) {
            return (
              <li key={href} className="relative flex justify-center">
                <Link
                  href={href}
                  className={cn(
                    "absolute -top-5 flex size-18 flex-col items-center justify-center rounded-full text-white shadow-lg ring-4 ring-slate-100 active:scale-95",
                    ativo ? "bg-brand-700" : "bg-brand-600",
                  )}
                >
                  <Icon className="size-8" />
                  <span className="text-[11px] font-bold">{label}</span>
                </Link>
              </li>
            );
          }
          return (
            <li key={href}>
              <Link
                href={href}
                className={cn(
                  "flex h-full flex-col items-center justify-center gap-0.5 text-xs font-medium",
                  ativo ? "text-brand-600" : "text-slate-500 active:text-slate-800",
                )}
              >
                <Icon className="size-6" strokeWidth={ativo ? 2.5 : 2} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
