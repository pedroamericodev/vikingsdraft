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
    <nav aria-label="Etapas da sessão" className="vl-scroll-x mb-6 flex min-w-[620px] overflow-x-auto border-b border-line">
      {items.map((item, index) => {
        const isActive = item.key === active;
        const count = counts[item.key];
        return (
          <Link
            key={item.key}
            href={`/admin/peneira/sessoes/${sessionId}?tab=${item.key}`}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex min-w-48 flex-1 items-center gap-3 border-b-2 px-4 py-3 text-left transition-colors",
              isActive ? "border-b-brand bg-surface-hover text-text" : "border-b-transparent text-text-dim hover:bg-surface-hover hover:text-text",
            )}
          >
            <span className={cn("font-mono text-[10px]", isActive ? "text-brand-soft" : "text-text-faint")}>0{index + 1}</span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-[11px] font-semibold tracking-[0.1em] uppercase">{item.label}</span>
              <span className="font-mono text-[10px] text-text-faint">
                {count !== undefined ? `${count} registro${count === 1 ? "" : "s"}` : "Abrir etapa"}
              </span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
