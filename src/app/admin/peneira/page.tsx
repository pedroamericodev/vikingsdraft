import Link from "next/link";
import { Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/admin/page-header";
import { EmptyState } from "@/components/admin/empty-state";
import { NoEventState } from "@/components/admin/no-event-state";
import { SessionStatusBadge } from "@/components/domain/status-badge";
import { formatDate } from "@/domain/format";
import { getCurrentEvent } from "@/server/services/events";
import { listSessionsWithCounts } from "@/server/services/sessions";

export default async function PeneiraPage() {
  const event = await getCurrentEvent();
  if (!event) return <NoEventState />;
  const sessions = await listSessionsWithCounts(event.id);

  const newButton = (
    <Link href="/admin/peneira/sessoes/nova" className={buttonVariants({ size: "sm" })}>
      <Plus data-icon="inline-start" />
      Nova sessão
    </Link>
  );

  return (
    <div>
      <PageHeader
        eyebrow={event.name}
        title="Peneira"
        description="Sessões de teste: convocação, check-in e times de teste."
        actions={newButton}
      />

      {sessions.length === 0 ? (
        <EmptyState
          title="Nenhuma sessão"
          description="Crie a primeira sessão para convocar jogadores e montar os times de teste."
          action={newButton}
        />
      ) : (
        <div className="border border-line">
          <Table>
            <TableHeader>
              <TableRow className="border-line hover:bg-transparent">
                <TableHead>Sessão</TableHead>
                <TableHead>Data</TableHead>
                <TableHead>Hora</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Convocados</TableHead>
                <TableHead className="text-right text-ok">Presentes</TableHead>
                <TableHead className="text-right text-danger">Ausentes</TableHead>
                <TableHead className="text-right">Pendentes</TableHead>
                <TableHead className="text-right">Partidas</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sessions.map((s) => (
                <TableRow key={s.id} className="border-line">
                  <TableCell>
                    <Link href={`/admin/peneira/sessoes/${s.id}`} className="font-semibold hover:text-brand-soft">
                      {s.name}
                    </Link>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{formatDate(s.date)}</TableCell>
                  <TableCell className="font-mono text-xs">{s.startTime ?? "—"}</TableCell>
                  <TableCell>
                    <SessionStatusBadge status={s.status} />
                  </TableCell>
                  <TableCell className="text-right font-mono">{s.called}</TableCell>
                  <TableCell className="text-right font-mono">{s.present}</TableCell>
                  <TableCell className="text-right font-mono">{s.absent}</TableCell>
                  <TableCell className="text-right font-mono">{s.pending}</TableCell>
                  <TableCell className="text-right font-mono">{s.matches}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
