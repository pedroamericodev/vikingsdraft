import { AlertTriangle, ArrowRight } from "lucide-react";
import { DraftStatusBadge } from "@/components/domain/status-badge";
import { positionLevel } from "@/domain/positions";
import type { DraftBoard } from "@/server/services/draft";
import { DraftControls } from "./draft-controls";

export function DraftOperationalBar({ board }: { board: DraftBoard }) {
  const { draft, teams, currentTeam, nextTeam, pool, slots } = board;
  const players = teams.flatMap((team) => team.players);
  const confirmed = players.length;
  const bots = players.filter((player) => player.nickname.startsWith("BOT ")).length;
  const improvised = players.filter(
    (player) => player.assignedPosition && positionLevel(player.positions, player.assignedPosition) === null,
  ).length;

  return (
    <section className="sticky top-[53px] z-40 mb-4 border border-line-strong bg-[rgba(11,14,19,0.96)] shadow-[0_12px_36px_rgba(0,0,0,0.38)] backdrop-blur-xl max-md:static">
      <div className="flex flex-wrap items-stretch">
        <div className="flex min-w-[148px] items-center gap-3 border-r border-line px-4 py-3">
          <DraftStatusBadge status={draft.status} />
          <div>
            <div className="vl-eyebrow">Rodada</div>
            <div className="font-display text-2xl leading-none font-extrabold">{draft.round}</div>
          </div>
        </div>

        <Metric label="Picks" value={slots == null ? String(confirmed) : `${confirmed}/${slots}`} />
        <Metric label="No pool" value={String(pool.total)} />
        <Metric label="Times" value={String(teams.length)} />

        <div className="flex min-w-[260px] flex-1 items-center gap-3 border-r border-line px-4 py-3">
          <div className="min-w-0">
            <div className="vl-eyebrow">Time atual</div>
            <div className="truncate font-display text-xl leading-none font-extrabold text-brand-soft uppercase">
              {currentTeam?.name ?? "—"}
            </div>
          </div>
          {nextTeam && nextTeam.id !== currentTeam?.id ? (
            <>
              <ArrowRight className="size-4 shrink-0 text-text-faint" aria-hidden />
              <div className="min-w-0">
                <div className="vl-eyebrow">Próximo</div>
                <div className="truncate font-semibold uppercase">{nextTeam.name}</div>
              </div>
            </>
          ) : null}
        </div>

        {(bots > 0 || improvised > 0) && (
          <div className="flex items-center gap-2 border-r border-line bg-warn/8 px-4 py-3 text-warn">
            <AlertTriangle className="size-4" aria-hidden />
            <div className="text-xs font-semibold">
              {bots > 0 ? `${bots} BOT${bots === 1 ? "" : "s"}` : null}
              {bots > 0 && improvised > 0 ? " · " : null}
              {improvised > 0 ? `${improvised} improviso${improvised === 1 ? "" : "s"}` : null}
            </div>
          </div>
        )}

        <div className="ml-auto flex items-center gap-2 px-3 py-2">
          <DraftControls draftId={draft.id} status={draft.status} hasPending={board.pendingPick != null} />
        </div>
      </div>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-[92px] border-r border-line px-4 py-3">
      <div className="vl-eyebrow">{label}</div>
      <div className="font-display text-2xl leading-none font-extrabold">{value}</div>
    </div>
  );
}
