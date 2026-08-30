import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, ListChecks } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { NoEventState } from "@/components/admin/no-event-state";
import { buttonVariants } from "@/components/ui/button";
import { POSITION_SHORT, POSITIONS } from "@/domain/positions";
import { DRAFT_MODE_LABELS } from "@/domain/statuses";
import { DraftControls } from "@/components/draft/draft-controls";
import { DraftSettings } from "@/components/draft/draft-settings";
import { DrawCard } from "@/components/draft/draw-card";
import { EventLog } from "@/components/draft/event-log";
import { StatePanel } from "@/components/draft/state-panel";
import { TeamColumns } from "@/components/draft/team-columns";
import { getCurrentEvent } from "@/server/services/events";
import { getDraftBoard } from "@/server/services/draft";

export const metadata = { title: "Condução do draft" };

export default async function DraftPage({ params }: PageProps<"/admin/draft/[id]">) {
  const { id } = await params;
  const event = await getCurrentEvent();
  if (!event) return <NoEventState />;
  const board = await getDraftBoard(id);
  if (!board || board.draft.eventId !== event.id) notFound();

  const { draft, teams } = board;
  const editable = draft.status === "SETUP" || draft.status === "READY";
  const running = draft.status === "LIVE" || draft.status === "PAUSED";
  const names = new Map<string, string>();
  for (const t of teams) for (const p of t.players) names.set(p.registrationId, p.nickname);
  for (const e of board.pool.entries) names.set(e.registrationId, e.nickname);
  if (board.pendingPick) names.set(board.pendingPick.registrationId, board.pendingPick.nickname);

  return (
    <>
      <PageHeader
        eyebrow={`${event.name} · Draft`}
        title={draft.name}
        actions={
          <>
            <Link href={`/admin/draft/${draft.id}/resultado`} className={buttonVariants({ variant: "outline" })}>
              <ListChecks aria-hidden /> Ver resultado
            </Link>
            <a
              href={`/draft/live/${draft.publicId}`}
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ variant: "outline" })}
            >
              <ExternalLink aria-hidden /> Abrir Draft Live
            </a>
            <DraftControls draftId={draft.id} status={draft.status} hasPending={board.pendingPick != null} />
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <StatePanel board={board} />
        <div className="flex flex-col gap-4">
          {running ? (
            <DrawCard
              draftId={draft.id}
              status={draft.status}
              mode={draft.mode}
              pendingPick={board.pendingPick}
              currentTeamName={board.currentTeam?.name ?? null}
              poolTotal={board.pool.total}
            />
          ) : null}
          {editable ? (
            <div className="flex flex-wrap gap-3 border border-line bg-bg-alt px-4 py-3 text-sm">
              <span>
                <span className="vl-eyebrow">Pool</span> <span className="font-display text-2xl font-extrabold">{board.pool.total}</span>
              </span>
              {POSITIONS.map((p) => (
                <span key={p} className="text-text-dim">
                  <span className="font-mono text-[10px] font-semibold">{POSITION_SHORT[p]}</span>{" "}
                  <span className="font-display text-lg font-bold text-text">{board.pool.byPosition[p]}</span>
                </span>
              ))}
              <span className="ml-auto text-text-dim">
                {teams.length} times × {draft.targetPerTeam ?? "∞"} ={" "}
                <span className="font-display text-lg font-bold text-text">{board.slots ?? "∞"}</span> vagas
              </span>
            </div>
          ) : null}
          {editable ? (
            <DraftSettings
              draft={{
                id: draft.id,
                name: draft.name,
                mode: draft.mode,
                targetPerTeam: draft.targetPerTeam,
                composition: draft.composition,
              }}
              teams={teams}
            />
          ) : null}
          <section>
            <h2 className="vl-title mb-3 text-xl">Times</h2>
            <TeamColumns
              teams={teams}
              targetPerTeam={draft.targetPerTeam}
              currentTeamId={running ? (board.currentTeam?.id ?? null) : null}
              mode={draft.mode}
              canRemove={running}
            />
          </section>
        </div>
      </div>

      {!editable ? (
        <section className="mt-6 flex flex-wrap gap-x-6 gap-y-1 border border-line bg-bg-alt px-4 py-3 text-xs text-text-dim">
          <span>
            Modo <span className="font-semibold text-text">{DRAFT_MODE_LABELS[draft.mode]}</span>
          </span>
          <span>
            Alvo por time <span className="font-semibold text-text">{draft.targetPerTeam ?? "sem limite"}</span>
          </span>
          {draft.mode === "BALANCED" ? (
            <span>
              Composição{" "}
              <span className="font-mono text-text">
                {POSITIONS.map((p) => `${POSITION_SHORT[p]} ${draft.composition[p] ?? 0}`).join(" · ")}
              </span>
            </span>
          ) : null}
          <span className="ml-auto">Configuração travada após o início.</span>
        </section>
      ) : null}

      <section className="mt-6">
        <h2 className="vl-title mb-3 text-xl">Histórico</h2>
        <EventLog events={board.events} names={names} />
      </section>
    </>
  );
}
