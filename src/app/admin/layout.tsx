import Image from "next/image";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { requireAdminPage } from "@/server/auth";
import { getCurrentEvent, listEvents } from "@/server/services/events";
import { AdminMobileNav, AdminSidebarNav } from "@/components/admin/admin-nav";
import { EventSwitcher } from "@/components/admin/event-switcher";
import { logoutAction } from "@/app/login/actions";

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireAdminPage();
  const [events, current] = await Promise.all([listEvents(), getCurrentEvent()]);

  return (
    <div className="vl-texture-page flex min-h-svh flex-col">
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-3 border-b border-line bg-[rgba(11,14,19,0.92)] px-4 backdrop-blur-[16px]">
        <Link href="/admin" className="flex min-w-0 items-center gap-2.5">
          <Image src="/images/escudo-vikings.webp" alt="" width={28} height={28} className="h-7 w-7 flex-none" />
          <span className="truncate font-display text-lg font-extrabold tracking-[0.03em] uppercase">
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

      <AdminMobileNav />

      <div className="flex flex-1">
        <aside className="hidden w-56 flex-none border-r border-line bg-bg-alt py-4 md:block">
          <AdminSidebarNav />
        </aside>
        <main className="min-w-0 flex-1 px-4 py-6 md:px-8">{children}</main>
      </div>
    </div>
  );
}
