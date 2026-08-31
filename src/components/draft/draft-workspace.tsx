"use client";

import { useMemo, useState } from "react";
import { Grid3X3, LayoutGrid, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Composition } from "@/domain/draft";
import type { DraftMode } from "@/domain/statuses";
import type { BoardTeam } from "@/server/services/draft";
import { TeamColumns } from "./team-columns";
import { TeamMatrix } from "./team-matrix";

type View = "matrix" | "cards";

function normalized(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export function DraftWorkspace({
  teams,
  composition,
  targetPerTeam,
  currentTeamId,
  mode,
  canRemove,
}: {
  teams: BoardTeam[];
  composition: Composition;
  targetPerTeam: number | null;
  currentTeamId: string | null;
  mode: DraftMode;
  canRemove: boolean;
}) {
  const [view, setView] = useState<View>(mode === "BALANCED" ? "matrix" : "cards");
  const [query, setQuery] = useState("");
  const filteredTeams = useMemo(() => {
    if (!query.trim()) return teams;
    const q = normalized(query);
    return teams
      .map((team) => ({
        ...team,
        players: team.players.filter((player) => normalized(`${player.nickname} ${player.name ?? ""}`).includes(q)),
      }))
      .map((team) => ({ ...team, confirmedCount: team.players.length }))
      .filter((team) => team.players.length > 0);
  }, [query, teams]);

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="vl-title text-xl">Times</h2>
          <p className="mt-1 text-xs text-text-dim">
            {teams.length} times · {teams.reduce((sum, team) => sum + team.confirmedCount, 0)} jogadores
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative block w-[min(320px,80vw)]">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-text-faint" aria-hidden />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar jogador"
              className="pl-8"
            />
          </label>
          {mode === "BALANCED" ? (
            <div className="flex border border-line">
              <Button size="sm" variant={view === "matrix" ? "default" : "ghost"} onClick={() => setView("matrix")}>
                <Grid3X3 aria-hidden /> Matriz
              </Button>
              <Button size="sm" variant={view === "cards" ? "default" : "ghost"} onClick={() => setView("cards")}>
                <LayoutGrid aria-hidden /> Cards
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      {view === "matrix" && mode === "BALANCED" ? (
        <TeamMatrix teams={teams} composition={composition} query={query.trim()} canRemove={canRemove} />
      ) : (
        <TeamColumns
          teams={filteredTeams}
          targetPerTeam={targetPerTeam}
          currentTeamId={currentTeamId}
          mode={mode}
          canRemove={canRemove}
        />
      )}
      {query && filteredTeams.length === 0 ? (
        <div className="border-x border-b border-line bg-bg-alt px-4 py-8 text-center text-sm text-text-dim">
          Nenhum jogador encontrado para “{query}”.
        </div>
      ) : null}
    </section>
  );
}
