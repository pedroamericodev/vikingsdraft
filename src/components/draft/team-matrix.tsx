import { AlertTriangle } from "lucide-react";
import { PositionStack } from "@/components/domain/position-badge";
import { cn } from "@/lib/utils";
import { POSITION_SHORT, POSITIONS, positionLevel, type Position } from "@/domain/positions";
import type { Composition } from "@/domain/draft";
import type { BoardPlayer, BoardTeam } from "@/server/services/draft";
import { RemovePickButton } from "./remove-pick-button";

type Slot = { position: Position; index: number; total: number };

function formationSlots(composition: Composition): Slot[] {
  return POSITIONS.flatMap((position) => {
    const total = composition[position] ?? 0;
    return Array.from({ length: total }, (_, index) => ({ position, index, total }));
  });
}

function normalized(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

function matches(player: BoardPlayer, query: string) {
  if (!query) return true;
  const q = normalized(query);
  return normalized(`${player.nickname} ${player.name ?? ""} ${player.positions.primaryPosition} ${player.assignedPosition ?? ""}`).includes(q);
}

export function TeamMatrix({
  teams,
  composition,
  query,
  canRemove,
}: {
  teams: BoardTeam[];
  composition: Composition;
  query: string;
  canRemove: boolean;
}) {
  const slots = formationSlots(composition);
  const byTeam = new Map(
    teams.map((team) => {
      const grouped = new Map<Position, BoardPlayer[]>();
      for (const player of team.players) {
        const position = player.assignedPosition ?? player.positions.primaryPosition;
        grouped.set(position, [...(grouped.get(position) ?? []), player]);
      }
      return [team.id, grouped] as const;
    }),
  );

  return (
    <div className="overflow-x-auto border border-line bg-bg-alt">
      <table className="min-w-max border-collapse text-sm">
        <thead className="sticky top-0 z-20 bg-bg-alt">
          <tr>
            <th className="sticky left-0 z-30 w-24 min-w-24 border-r border-b border-line bg-bg-alt px-3 py-3 text-left vl-eyebrow">
              Formação
            </th>
            {teams.map((team) => (
              <th key={team.id} className="w-[220px] min-w-[220px] border-r border-b border-line px-3 py-3 text-left last:border-r-0">
                <div className="flex items-baseline gap-2">
                  <span className="font-display text-2xl leading-none font-extrabold text-brand-soft">{team.draftOrder ?? "—"}</span>
                  <span className="font-display text-lg leading-none font-bold uppercase">{team.name}</span>
                </div>
                <div className="mt-1 font-mono text-[10px] text-text-faint">{team.confirmedCount} jogadores</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {slots.map((slot) => (
            <tr key={`${slot.position}-${slot.index}`}>
              <th className="sticky left-0 z-10 border-r border-b border-line bg-bg px-3 py-2 text-left">
                <span className="font-mono text-xs font-bold text-brand-soft">{POSITION_SHORT[slot.position]}</span>
                {slot.total > 1 ? <span className="ml-1 text-[10px] text-text-faint">{slot.index + 1}</span> : null}
              </th>
              {teams.map((team) => {
                const player = byTeam.get(team.id)?.get(slot.position)?.[slot.index] ?? null;
                return (
                  <td key={team.id} className="border-r border-b border-line p-0 align-top last:border-r-0">
                    {player ? (
                      <MatrixPlayer
                        player={player}
                        teamName={team.name}
                        assignedPosition={slot.position}
                        matched={matches(player, query)}
                        searching={query.length > 0}
                        canRemove={canRemove}
                      />
                    ) : (
                      <div className="min-h-[72px] px-3 py-2 text-xs text-text-faint">Vaga</div>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MatrixPlayer({
  player,
  teamName,
  assignedPosition,
  matched,
  searching,
  canRemove,
}: {
  player: BoardPlayer;
  teamName: string;
  assignedPosition: Position;
  matched: boolean;
  searching: boolean;
  canRemove: boolean;
}) {
  const improvised = positionLevel(player.positions, assignedPosition) === null;
  const bot = player.nickname.startsWith("BOT ");
  return (
    <div
      className={cn(
        "group min-h-[72px] px-3 py-2 transition-colors",
        searching && !matched && "opacity-25",
        matched && searching && "bg-brand/12 shadow-[inset_3px_0_0_var(--color-brand)]",
        (bot || improvised) && "bg-warn/5",
      )}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="break-words font-semibold leading-tight">{player.nickname}</div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[9px] text-text-faint">#{player.pickNumber}</span>
            <PositionStack set={player.positions} className="[&>span]:h-4 [&>span]:px-1 [&>span]:text-[8px]" />
          </div>
          {(bot || improvised) && (
            <div className="mt-1 inline-flex items-center gap-1 text-[9px] font-semibold text-warn uppercase">
              <AlertTriangle className="size-3" aria-hidden /> {bot ? "BOT" : "fora de posição"}
            </div>
          )}
        </div>
        {canRemove ? <RemovePickButton pickId={player.pickId} nickname={player.nickname} teamName={teamName} /> : null}
      </div>
    </div>
  );
}
