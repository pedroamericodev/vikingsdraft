import Link from "next/link";
import { cn } from "@/lib/utils";

export const SESSION_TABS = ["convocacao", "checkin", "partidas"] as const;
export type SessionTab = (typeof SESSION_TABS)[number];

export function parseSessionTab(raw: string | string[] | undefined): SessionTab {
  return typeof raw === "string" && (SESSION_TABS as readonly string[]).includes(raw) ? (raw as SessionTab) : "convocacao";
}

export function SessionTabs({
  sessionId,
  active,
  counts,
}: {
  sessionId: string;
  active: SessionTab;
  counts: Partial<Record<SessionTab, number>>;
}) {
  const items: { key: SessionTab; label: string }[] = [
    { key: "convocacao", label: "Convocação" },
    { key: "checkin", label: "Check-in" },
    { key: "partidas", label: "Times & partidas" },
  ];
  return (
    <nav aria-label="Abas da sessão" className="vl-scroll-x mb-5 flex gap-1 overflow-x-auto border-b border-line">
      {items.map((item) => {
        const isActive = item.key === active;
        const count = counts[item.key];
        return (
          <Link
            key={item.key}
            href={`/admin/peneira/sessoes/${sessionId}?tab=${item.key}`}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex flex-none items-center gap-2 border-b-2 px-3 py-2.5 text-[11px] font-semibold tracking-[0.12em] whitespace-nowrap uppercase transition-colors",
              isActive ? "border-brand text-text" : "border-transparent text-text-dim hover:text-text",
            )}
          >
            {item.label}
            {count !== undefined ? (
              <span className={cn("font-mono text-[10px]", isActive ? "text-brand-soft" : "text-text-faint")}>{count}</span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
