import Image from "next/image";
import type { ReactNode } from "react";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="vl-texture-wash flex min-h-svh flex-col">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-3">
          <Image src="/images/escudo-vikings.webp" alt="Vikings League" width={36} height={36} className="h-9 w-9 flex-none" priority />
          <div className="inline-flex items-center gap-[9px] text-[10px] font-semibold tracking-[0.2em] text-text-dim uppercase">
            <span className="h-1.5 w-1.5 bg-brand vl-pulse" aria-hidden />
            Vikings League · Peneira
          </div>
        </div>
      </header>
      <main className="flex-1 px-4 py-8 sm:py-12">
        <div className="mx-auto max-w-xl">{children}</div>
      </main>
      <footer className="border-t border-line px-4 py-4 text-center text-[10px] font-semibold tracking-[0.16em] text-text-faint uppercase">
        Vikings League · Pro Clubs · EA Sports FC
      </footer>
    </div>
  );
}
