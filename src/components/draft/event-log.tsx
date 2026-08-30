import { formatDateTime } from "@/domain/format";
import { INVALIDATION_REASON_LABELS, type InvalidationReason } from "@/domain/statuses";
import type { BoardEvent } from "@/server/services/draft";

const TYPE_LABELS: Record<string, string> = {
  DRAFT_CREATED: "Draft criado",
  ORDER_DRAWN: "Ordem sorteada",
  DRAFT_STARTED: "Draft iniciado",
  PLAYER_DRAWN: "Jogador sorteado",
  PLAYER_ASSIGNED: "Jogador confirmado",
  DRAW_INVALIDATED: "Sorteio invalidado",
  PLAYER_REMOVED: "Jogador removido",
  DRAFT_PAUSED: "Pausado",
  DRAFT_RESUMED: "Retomado",
  DRAFT_FINISHED: "Finalizado",
};

function str(v: unknown): string | null {
  return typeof v === "string" ? v : null;
}

function summarize(e: BoardEvent, names: Map<string, string>): string {
  const p = (e.payload ?? {}) as Record<string, unknown>;
  const nick = (id: unknown) => (typeof id === "string" ? (names.get(id) ?? id) : "?");
  switch (e.type) {
    case "ORDER_DRAWN":
      return Array.isArray(p.names) ? (p.names as string[]).join(" → ") : "";
    case "PLAYER_DRAWN":
      return `#${p.pickNumber} ${str(p.nickname) ?? nick(p.result)} → ${str(p.teamName) ?? ""} (${Array.isArray(p.candidateSet) ? p.candidateSet.length : "?"} candidatos)`;
    case "PLAYER_ASSIGNED":
      return `#${p.pickNumber} ${nick(p.registrationId)}${p.assignedPosition ? ` como ${p.assignedPosition}` : ""}`;
    case "DRAW_INVALIDATED":
    case "PLAYER_REMOVED": {
      const reason = str(p.reason) as InvalidationReason | null;
      return `#${p.pickNumber} ${nick(p.registrationId)} · ${reason ? INVALIDATION_REASON_LABELS[reason] : ""}${p.removedFromPool ? " · removido do processo" : ""}`;
    }
    case "DRAFT_FINISHED":
      return Array.isArray(p.teams)
        ? (p.teams as Array<{ name: string; registrationIds: string[] }>).map((t) => `${t.name}: ${t.registrationIds.length}`).join(" · ")
        : "";
    default:
      return "";
  }
}

export function EventLog({ events, names }: { events: BoardEvent[]; names: Map<string, string> }) {
  if (events.length === 0) return <p className="text-sm text-text-dim">Sem eventos.</p>;
  return (
    <ol className="divide-y divide-line border border-line bg-bg-alt">
      {[...events].reverse().map((e) => (
        <li key={e.id}>
          <details className="group">
            <summary className="flex cursor-pointer flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2 text-sm hover:bg-surface-hover">
              <span className="font-mono text-[10px] text-text-faint">{formatDateTime(e.createdAt)}</span>
              <span className="text-[11px] font-semibold tracking-[0.12em] text-brand-soft uppercase">
                {TYPE_LABELS[e.type] ?? e.type}
              </span>
              <span className="min-w-0 flex-1 truncate text-text-muted">{summarize(e, names)}</span>
              {e.actor ? <span className="text-[10px] text-text-faint">{e.actor}</span> : null}
            </summary>
            <pre className="vl-scroll-x max-h-64 overflow-auto border-t border-line bg-black/30 px-3 py-2 font-mono text-[11px] leading-relaxed text-text-dim">
              {JSON.stringify(e.payload, null, 2)}
            </pre>
          </details>
        </li>
      ))}
    </ol>
  );
}
