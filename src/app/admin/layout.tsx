import Image from "next/image";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { requireAdminPage } from "@/server/auth";
import { getCurrentEvent, listEvents } from "@/server/services/events";
import { EVENT_STATUS_LABELS } from "@/domain/statuses";
import { AdminMobileNav, AdminSidebarNav } from "@/components/admin/admin-nav";
import { EventSwitcher } from "@/components/admin/event-switcher";
import { logoutAction } from "@/app/login/actions";

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireAdminPage();
  const [events, current] = await Promise.all([listEvents(), getCurrentEvent()]);

  return (
    <div className="vl-texture-page flex min-h-svh flex-col">
      <header className="sticky top-0 z-40 flex h-[52px] items-center justify-between gap-3 border-b border-line bg-[rgba(7,9,13,0.94)] px-4 backdrop-blur-[16px]">
        <Link href="/admin" className="flex min-w-0 items-center gap-2.5">
          <Image src="/images/escudo-vikings.webp" alt="" width={28} height={28} className="h-7 w-7 flex-none" />
          <span className="truncate font-display text-lg font-bold tracking-[0.06em] uppercase">
            Vikings <span className="text-brand">Tryout</span>
          </span>
        </Link>
        <div className="flex items-center gap-3">
          <EventSwitcher events={events} currentId={current?.id ?? null} />
          <form action={logoutAction}>
            <button
              type="submit"
              className="flex h-8 items-center gap-1.5 border border-line-strong px-2.5 text-[11px] font-semibold tracking-[0.12em] text-text-dim uppercase transition-colors hover:border-white hover:text-text"
              title="Sair"
            >
              <LogOut width={14} height={14} strokeWidth={1.8} aria-hidden />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </form>
        </div>
      </header>

      {current ? (
        <div className="hidden h-11 items-center gap-3 border-b border-line-strong bg-surface px-4 md:flex">
          <span className="vl-eyebrow text-text-faint">Evento</span>
          <span className="font-display text-lg leading-none font-bold tracking-[0.035em] uppercase">{current.name}</span>
          <span className="text-text-faint">/</span>
          <span className="text-xs text-text-dim">Central operacional</span>
          <span className="ml-auto inline-flex items-center gap-2 border border-brand/40 bg-brand/10 px-2.5 py-1 font-mono text-[10px] font-medium tracking-[0.08em] text-brand-soft uppercase">
            <span className="size-1.5 bg-brand" aria-hidden />
            {EVENT_STATUS_LABELS[current.status]}
          </span>
        </div>
      ) : null}

      <AdminMobileNav />

      <div className="flex flex-1">
        <aside className="hidden w-56 flex-none border-r border-line bg-[rgba(10,13,18,0.96)] py-4 md:block">
          <AdminSidebarNav />
        </aside>
        <main className="min-w-0 flex-1 px-4 py-6 md:px-8">{children}</main>
      </div>
    </div>
  );
}
