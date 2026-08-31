"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  ClipboardList,
  Dices,
  LayoutDashboard,
  ListOrdered,
  Plug,
  Settings,
  Shield,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const ADMIN_NAV: Array<{ href: string; label: string; icon: LucideIcon }> = [
  { href: "/admin", label: "Painel", icon: LayoutDashboard },
  { href: "/admin/pendencias", label: "Pendências", icon: AlertTriangle },
  { href: "/admin/jogadores", label: "Jogadores", icon: Users },
  { href: "/admin/peneira", label: "Peneira", icon: ClipboardList },
  { href: "/admin/avaliacoes", label: "Avaliações", icon: ListOrdered },
  { href: "/admin/classificacao", label: "Classificação", icon: Shield },
  { href: "/admin/draft", label: "Draft", icon: Dices },
  { href: "/admin/integracoes", label: "Integrações", icon: Plug },
  { href: "/admin/configuracoes", label: "Configurações", icon: Settings },
];

const NAV_SECTIONS = [
  { label: "Operação", items: ADMIN_NAV.slice(0, 7) },
  { label: "Sistema", items: ADMIN_NAV.slice(7) },
];

function isActive(pathname: string, href: string) {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(href + "/");
}

export function AdminSidebarNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Seções do painel" className="flex flex-col gap-5">
      {NAV_SECTIONS.map((section) => (
        <div key={section.label}>
          <div className="vl-eyebrow px-4 pb-2 text-text-faint">{section.label}</div>
          <div className="flex flex-col gap-0.5">
            {section.items.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 border-l-2 px-4 py-2.5 text-[11px] font-semibold tracking-[0.1em] uppercase transition-colors",
                    active
                      ? "border-brand bg-surface-hover text-text"
                      : "border-transparent text-text-dim hover:bg-surface-hover hover:text-text",
                  )}
                >
                  <item.icon width={16} height={16} strokeWidth={1.8} aria-hidden />
                  {item.label}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

export function AdminMobileNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Seções do painel"
      className="vl-scroll-x flex gap-1 overflow-x-auto border-b border-line bg-bg-alt px-2 md:hidden"
    >
      {ADMIN_NAV.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex flex-none items-center gap-1.5 border-b-2 px-3 py-2.5 text-[11px] font-semibold tracking-[0.12em] whitespace-nowrap uppercase",
              active ? "border-brand text-text" : "border-transparent text-text-dim",
            )}
          >
            <item.icon width={14} height={14} strokeWidth={1.8} aria-hidden />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
