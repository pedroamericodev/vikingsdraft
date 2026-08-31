import { cn } from "@/lib/utils";
import { AlertTriangle } from "lucide-react";
import { PositionStack } from "@/components/domain/position-badge";
import { POSITION_SHORT, positionLevel } from "@/domain/positions";
import type { DraftMode } from "@/domain/statuses";
import type { BoardTeam } from "@/server/services/draft";
import { RemovePickButton } from "./remove-pick-button";

export function TeamColumns({
  teams,
  targetPerTeam,
  currentTeamId,
  mode,
  canRemove,
}: {
  teams: BoardTeam[];
  targetPerTeam: number | null;
  currentTeamId: string | null;
  mode: DraftMode;
  canRemove: boolean;
}) {
  if (teams.length === 0) {
    return <p className="text-sm text-text-dim">Nenhum time cadastrado.</p>;
  }
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {teams.map((team) => {
        const current = team.id === currentTeamId;
        const remaining = targetPerTeam != null ? Math.max(0, targetPerTeam - team.confirmedCount) : null;
        return (
          <section
            key={team.id}
            className={cn(
              "flex flex-col border bg-bg-alt",
              current ? "border-brand/60 shadow-[inset_0_2px_0_0_var(--color-brand)]" : "border-line",
            )}
          >
            <header className="flex items-start justify-between gap-2 border-b border-line px-3 py-2.5">
              <div className="flex min-w-0 items-baseline gap-2">
                <span className={cn("font-display text-2xl leading-none font-extrabold", current ? "text-brand-soft" : "text-text-dim")}>
                  {team.draftOrder ?? "—"}
                </span>
                <div className="min-w-0">
                  <div className="truncate font-display text-lg leading-none font-bold uppercase">{team.name}</div>
                  {team.captain ? <div className="mt-1 truncate text-[11px] text-text-faint">Cap. {team.captain}</div> : null}
                </div>
              </div>
              <div className="text-right font-mono text-xs text-text-dim">
                {team.confirmedCount}
                {targetPerTeam != null ? `/${targetPerTeam}` : ""}
              </div>
            </header>
            <ol className="flex-1 divide-y divide-line">
              {team.players.map((p) => (
                <li key={p.pickId} className="group flex items-center gap-2 px-3 py-1.5 text-sm">
                  <span className="w-6 font-mono text-[10px] text-text-faint">#{p.pickNumber}</span>
                  <span className="min-w-0 flex-1 break-words font-semibold leading-tight">{p.nickname}</span>
                  {mode === "BALANCED" && p.assignedPosition ? (
                    <span className="font-mono text-[10px] font-semibold text-brand-soft">{POSITION_SHORT[p.assignedPosition]}</span>
                  ) : null}
                  <PositionStack set={p.positions} />
                  {p.assignedPosition && positionLevel(p.positions, p.assignedPosition) === null ? (
                    <span title="Jogador escalado fora das posições cadastradas" className="text-warn">
                      <AlertTriangle className="size-3.5" aria-hidden />
                    </span>
                  ) : null}
                  {canRemove ? <RemovePickButton pickId={p.pickId} nickname={p.nickname} teamName={team.name} /> : null}
                </li>
              ))}
              {remaining != null
                ? Array.from({ length: remaining }, (_, i) => (
                    <li key={`slot-${i}`} className="px-3 py-1.5 text-xs text-text-faint">
                      <span className="inline-block w-6 font-mono text-[10px]">·</span>
                      vaga
                    </li>
                  ))
                : null}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
