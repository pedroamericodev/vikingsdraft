import Link from "next/link";
import { notFound } from "next/navigation";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/admin/page-header";
import { NoEventState } from "@/components/admin/no-event-state";
import { EmptyState } from "@/components/admin/empty-state";
import { SessionStatusBadge, ToneBadge } from "@/components/domain/status-badge";
import { CallupFilters } from "@/components/tryout/callup-filters";
import { CallupPanel } from "@/components/tryout/callup-panel";
import { CheckinList } from "@/components/tryout/checkin-list";
import { MatchBoard } from "@/components/tryout/match-board";
import { MatchControls } from "@/components/tryout/match-controls";
import { MatchCreateForm } from "@/components/tryout/match-create-form";
import { SessionStatusActions } from "@/components/tryout/session-status-actions";
import { SessionTabs, parseSessionTab } from "@/components/tryout/session-tabs";
import { formatDate } from "@/domain/format";
import { isPosition } from "@/domain/positions";
import { getCurrentEvent } from "@/server/services/events";
import { getMatchCandidates, getMatchLineup, listSessionMatches } from "@/server/services/matches";
import {
  SESSION_TRANSITIONS,
  getSessionPlayers,
  getSessionSummary,
  listCallableRegistrations,
} from "@/server/services/sessions";

function one(v: string | string[] | undefined): string {
  return typeof v === "string" ? v : "";
}

export default async function SessaoPage(props: PageProps<"/admin/peneira/sessoes/[id]">) {
  const [{ id }, searchParams, event] = await Promise.all([props.params, props.searchParams, getCurrentEvent()]);
  if (!event) return <NoEventState />;
  const session = await getSessionSummary(id);
  if (!session || session.eventId !== event.id) notFound();

  const tab = parseSessionTab(searchParams.tab);
  const canCallUp = session.status !== "FINISHED" && session.status !== "CANCELLED";

  return (
    <div>
      <PageHeader
        eyebrow={`${event.name} · ${formatDate(session.date)}${session.startTime ? ` · ${session.startTime}` : ""}`}
        title={session.name}
        description={session.notes ?? undefined}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <SessionStatusBadge status={session.status} />
            <SessionStatusActions sessionId={session.id} status={session.status} targets={SESSION_TRANSITIONS[session.status]} />
          </div>
        }
      />

      <section aria-label="Resumo da sessão" className="mb-5 flex flex-wrap divide-x divide-line border-y border-line bg-bg-alt">
        <SessionMetric label="Convocados" value={session.called} />
        <SessionMetric label="Presentes" value={session.present} tone="text-ok" />
        <SessionMetric label="Ausentes" value={session.absent} tone="text-danger" />
        <SessionMetric label="Pendentes" value={session.pending} />
        <SessionMetric label="Partidas" value={session.matches} />
      </section>

      <SessionTabs
        sessionId={session.id}
        active={tab}
        counts={{ convocacao: session.called, checkin: session.pending, partidas: session.matches }}
      />

      {tab === "convocacao" ? <CallupTab eventId={event.id} sessionId={session.id} searchParams={searchParams} canCallUp={canCallUp} /> : null}
      {tab === "checkin" ? <CheckinTab sessionId={session.id} /> : null}
      {tab === "partidas" ? <MatchesTab sessionId={session.id} searchParams={searchParams} cancelled={session.status === "CANCELLED"} /> : null}
    </div>
  );
}

function SessionMetric({ label, value, tone = "text-text" }: { label: string; value: number; tone?: string }) {
  return (
    <div className="min-w-28 flex-1 px-3 py-2.5 sm:px-4">
      <div className={`font-display text-2xl leading-none ${tone}`}>{value}</div>
      <div className="mt-1 font-mono text-[9px] tracking-[0.12em] text-text-faint uppercase">{label}</div>
    </div>
  );
}

async function CallupTab({
  eventId,
  sessionId,
  searchParams,
  canCallUp,
}: {
  eventId: string;
  sessionId: string;
  searchParams: Record<string, string | string[] | undefined>;
  canCallUp: boolean;
}) {
  const q = one(searchParams.q);
  const posRaw = one(searchParams.pos);
  const position = isPosition(posRaw) ? posRaw : null;
  const [callable, called] = await Promise.all([
    listCallableRegistrations(eventId, sessionId, { q, position }),
    getSessionPlayers(sessionId),
  ]);
  return (
    <div>
      <div className="mb-4">
        <CallupFilters sessionId={sessionId} q={q} position={position} />
      </div>
      <CallupPanel
        sessionId={sessionId}
        callable={callable}
        called={called}
        position={position}
        filtered={Boolean(q || position)}
        canCallUp={canCallUp}
      />
    </div>
  );
}

async function CheckinTab({ sessionId }: { sessionId: string }) {
  const players = await getSessionPlayers(sessionId);
  return <CheckinList sessionId={sessionId} players={players} />;
}

async function MatchesTab({
  sessionId,
  searchParams,
  cancelled,
}: {
  sessionId: string;
  searchParams: Record<string, string | string[] | undefined>;
  cancelled: boolean;
}) {
  const matches = await listSessionMatches(sessionId);
  const wanted = one(searchParams.match);
  const selectedId = matches.some((m) => m.id === wanted) ? wanted : (matches.at(-1)?.id ?? null);
  const [lineup, candidates] = selectedId
    ? await Promise.all([getMatchLineup(selectedId), getMatchCandidates(sessionId, selectedId)])
    : [null, []];

  return (
    <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
      <aside className="space-y-3">
        <MatchCreateForm sessionId={sessionId} nextNumber={matches.length + 1} disabled={cancelled} />
        {matches.length > 0 ? (
          <ul className="divide-y divide-line border border-line">
            {matches.map((m) => {
              const active = m.id === selectedId;
              return (
                <li key={m.id}>
                  <Link
                    href={`/admin/peneira/sessoes/${sessionId}?tab=partidas&match=${m.id}`}
                    className={cn(
                      "flex items-center justify-between gap-2 border-l-2 px-3 py-2 text-sm transition-colors",
                      active ? "border-brand bg-surface-hover text-text" : "border-transparent text-text-dim hover:bg-surface-hover hover:text-text",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{m.name ?? "Partida"}</span>
                      <span className="block truncate text-xs text-text-faint">
                        {m.teamAName} {m.scoreA ?? "–"} × {m.scoreB ?? "–"} {m.teamBName}
                      </span>
                    </span>
                    <span className="flex flex-none flex-col items-end gap-1">
                      {m.endedAt ? (
                        <ToneBadge tone="ok">Fim</ToneBadge>
                      ) : m.startedAt ? (
                        <ToneBadge tone="info">Ao vivo</ToneBadge>
                      ) : null}
                      <span className="font-mono text-[10px] text-text-faint">{m.playersCount} esc.</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : null}
      </aside>

      <div className="min-w-0 space-y-4">
        {lineup ? (
          <>
            <MatchControls match={lineup} sessionId={sessionId} />
            <MatchBoard match={lineup} candidates={candidates} sessionId={sessionId} />
          </>
        ) : (
          <EmptyState
            title="Nenhuma partida"
            description="Crie uma partida para escalar os times de teste. Só jogadores PRESENTES na sessão podem ser escalados."
          />
        )}
      </div>
    </div>
  );
}
