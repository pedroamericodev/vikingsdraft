import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { NoEventState } from "@/components/admin/no-event-state";
import { EmptyState } from "@/components/admin/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DraftStatusBadge } from "@/components/domain/status-badge";
import { DeleteDraftButton } from "@/components/draft/delete-draft-button";
import { DRAFT_MODE_LABELS } from "@/domain/statuses";
import { formatDateTime } from "@/domain/format";
import { getCurrentEvent } from "@/server/services/events";
import { getDraftCapacity, listDrafts } from "@/server/services/draft";

export const metadata = { title: "Draft" };

export default async function DraftListPage() {
  const event = await getCurrentEvent();
  if (!event) return <NoEventState />;
  const [drafts, capacity] = await Promise.all([listDrafts(event.id), getDraftCapacity(event.id)]);

  const newLink = (
    <Link href="/admin/draft/novo" className={buttonVariants()}>
      <Plus aria-hidden /> Novo draft
    </Link>
  );

  return (
    <>
      <PageHeader eyebrow={event.name} title="Draft" description="Sorteio auditável dos times a partir dos inscritos." actions={newLink} />
      <div className="mb-6 flex flex-wrap items-baseline gap-x-3 border border-line bg-bg-alt px-4 py-3">
        <span className="vl-eyebrow">Capacidade atual</span>
        <span className="font-display text-2xl font-extrabold text-brand-soft">{capacity.fullTeams} times de 11</span>
        <span className="text-xs text-text-dim">
          {capacity.registeredPlayers} jogadores inscritos · {capacity.remainingPlayers} restantes · capacidade por quantidade
        </span>
      </div>
      {drafts.length === 0 ? (
        <EmptyState title="Nenhum draft" description="Crie um draft para configurar times e sortear." action={newLink} />
      ) : (
        <div className="border border-line bg-bg-alt">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Modo</TableHead>
                <TableHead className="text-right">Times</TableHead>
                <TableHead className="text-right">Picks</TableHead>
                <TableHead>Criado</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {drafts.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="font-semibold">
                    <Link href={`/admin/draft/${d.id}`} className="hover:text-brand-soft">
                      {d.name}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <DraftStatusBadge status={d.status} />
                  </TableCell>
                  <TableCell className="text-text-dim">{DRAFT_MODE_LABELS[d.mode]}</TableCell>
                  <TableCell className="text-right font-mono">{d.teamCount}</TableCell>
                  <TableCell className="text-right font-mono">
                    {d.confirmedPicks}
                    {d.slots != null ? <span className="text-text-faint">/{d.slots}</span> : null}
                  </TableCell>
                  <TableCell className="text-text-dim">{formatDateTime(d.createdAt)}</TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Link href={`/admin/draft/${d.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      Abrir
                    </Link>
                    {d.status === "FINISHED" ? (
                      <Link
                        href={`/admin/draft/${d.id}/resultado`}
                        className={buttonVariants({ variant: "ghost", size: "sm", className: "ml-1" })}
                      >
                        Resultado
                      </Link>
                    ) : null}
                    <DeleteDraftButton draftId={d.id} draftName={d.name} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
