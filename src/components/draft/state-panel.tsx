import { cn } from "@/lib/utils";
import { DraftStatusBadge } from "@/components/domain/status-badge";
import { POSITION_SHORT, POSITIONS } from "@/domain/positions";
import { DRAFT_MODE_LABELS } from "@/domain/statuses";
import type { DraftBoard } from "@/server/services/draft";

export function StatePanel({ board }: { board: DraftBoard }) {
  const { draft, teams, currentTeam, nextTeam, pool, slots } = board;
  const confirmed = teams.reduce((s, t) => s + t.confirmedCount, 0);
  return (
    <aside className="flex flex-col gap-4 border border-line bg-bg-alt p-4">
      <div className="flex items-center justify-between gap-2">
        <DraftStatusBadge status={draft.status} />
        <span className="vl-eyebrow">{DRAFT_MODE_LABELS[draft.mode]}</span>
      </div>

      <div className="grid grid-cols-2 gap-3 border-y border-line py-3">
        <div>
          <div className="vl-eyebrow">Rodada</div>
          <div className="font-display text-5xl leading-[0.9] font-extrabold">{draft.round}</div>
        </div>
        <div>
          <div className="vl-eyebrow">Picks</div>
          <div className="font-display text-5xl leading-[0.9] font-extrabold">
            {confirmed}
            {slots != null ? <span className="text-2xl text-text-faint">/{slots}</span> : null}
          </div>
        </div>
      </div>

      <div>
        <div className="vl-eyebrow">Time atual</div>
        <div className="mt-1 font-display text-[clamp(28px,2.6vw,40px)] leading-[0.9] font-extrabold text-brand-soft uppercase">
          {currentTeam?.name ?? "—"}
        </div>
        {nextTeam && nextTeam.id !== currentTeam?.id ? (
          <div className="mt-2 text-xs text-text-dim">
            Próximo: <span className="font-semibold text-text">{nextTeam.name}</span>
          </div>
        ) : null}
      </div>

      <ol className="divide-y divide-line border-y border-line">
        {teams.map((t) => (
          <li
            key={t.id}
            className={cn("flex items-center gap-2 py-1.5 text-sm", t.id === currentTeam?.id && "text-brand-soft")}
          >
            <span className="w-5 font-display text-lg font-extrabold">{t.draftOrder ?? "—"}</span>
            <span className="min-w-0 flex-1 truncate font-semibold uppercase">{t.shortName ?? t.name}</span>
            <span className="font-mono text-xs text-text-dim">
              {t.confirmedCount}
              {draft.targetPerTeam != null ? `/${draft.targetPerTeam}` : ""}
            </span>
          </li>
        ))}
      </ol>

      <div>
        <div className="flex items-baseline justify-between">
          <span className="vl-eyebrow">Pool restante</span>
          <span className="font-display text-3xl leading-none font-extrabold">{pool.total}</span>
        </div>
        <div className="mt-2 grid grid-cols-6 gap-1">
          {POSITIONS.map((p) => (
            <div key={p} className="border border-line bg-black/20 px-1 py-1.5 text-center">
              <div className="font-display text-xl leading-none font-extrabold">{pool.byPosition[p]}</div>
              <div className="mt-1 font-mono text-[9px] font-semibold tracking-wider text-text-dim">{POSITION_SHORT[p]}</div>
            </div>
          ))}
        </div>
        <p className="mt-1.5 text-[10px] text-text-faint">Contagem por posição primária.</p>
      </div>
    </aside>
  );
}
