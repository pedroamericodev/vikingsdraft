import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { NoEventState } from "@/components/admin/no-event-state";
import { EmptyState } from "@/components/admin/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PositionBadge } from "@/components/domain/position-badge";
import { EvaluationsFilters } from "@/components/evaluations/evaluations-filters";
import { NewEvaluationButton } from "@/components/evaluations/player-picker";
import { getCurrentEvent } from "@/server/services/events";
import { listEvaluations, listRegistrationOptions, listSessionsWithMatches } from "@/server/services/evaluations";
import { isPosition } from "@/domain/positions";
import { formatDateTime, formatScore } from "@/domain/format";

function first(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

export default async function EvaluationsPage({ searchParams }: PageProps<"/admin/avaliacoes">) {
  const event = await getCurrentEvent();
  if (!event) return <NoEventState />;

  const sp = await searchParams;
  const sessionId = first(sp.sessionId);
  const positionRaw = first(sp.position);
  const position = isPosition(positionRaw) ? positionRaw : null;
  const q = first(sp.q).trim();

  const [evaluations, sessions, registrations] = await Promise.all([
    listEvaluations(event.id, { sessionId: sessionId || null, position, q: q || null }),
    listSessionsWithMatches(event.id),
    listRegistrationOptions(event.id),
  ]);

  return (
    <>
      <PageHeader
        eyebrow={event.name}
        title="Avaliações"
        description="Cada avaliação é um registro novo; nada é sobrescrito."
        actions={<NewEvaluationButton registrations={registrations} />}
      />

      <EvaluationsFilters
        sessions={sessions.map((s) => ({ id: s.id, name: s.name }))}
        sessionId={sessionId}
        position={position ?? ""}
        q={q}
      />

      {evaluations.length === 0 ? (
        <EmptyState
          title="Nenhuma avaliação"
          description={q || sessionId || position ? "Nada bate com os filtros." : "Abra o seletor e avalie o primeiro jogador."}
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="border-line">
              <TableHead>Data</TableHead>
              <TableHead>Jogador</TableHead>
              <TableHead>Sessão</TableHead>
              <TableHead>Posição</TableHead>
              <TableHead className="text-right">Nota</TableHead>
              <TableHead>Avaliador</TableHead>
              <TableHead>2ª</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {evaluations.map((e) => (
              <TableRow key={e.id} className="border-line">
                <TableCell className="font-mono text-xs text-text-dim">{formatDateTime(e.createdAt)}</TableCell>
                <TableCell>
                  <Link href={`/admin/jogadores/${e.registrationId}`} className="font-semibold hover:text-brand-soft">
                    {e.player.nickname}
                  </Link>
                </TableCell>
                <TableCell className="text-text-dim">
                  {e.sessionName ?? "—"}
                  {e.matchName ? <span className="text-text-faint"> · {e.matchName}</span> : null}
                </TableCell>
                <TableCell>{e.positionPlayed ? <PositionBadge position={e.positionPlayed} /> : "—"}</TableCell>
                <TableCell className="text-right font-mono text-base font-semibold text-brand-soft">{formatScore(e.overall)}</TableCell>
                <TableCell className="text-text-dim">{e.evaluator ?? "—"}</TableCell>
                <TableCell>{e.isSecond ? <span className="vl-eyebrow text-warn">2ª</span> : null}</TableCell>
                <TableCell className="text-right">
                  <Link href={`/admin/avaliacoes/${e.id}`} className="text-xs font-semibold tracking-wider text-brand-soft uppercase hover:underline">
                    Detalhe
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  );
}
