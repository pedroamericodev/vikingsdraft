import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { NoEventState } from "@/components/admin/no-event-state";
import { EmptyState } from "@/components/admin/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DraftStatusBadge } from "@/components/domain/status-badge";
import { DRAFT_MODE_LABELS } from "@/domain/statuses";
import { formatDateTime } from "@/domain/format";
import { getCurrentEvent } from "@/server/services/events";
import { listDrafts } from "@/server/services/draft";

export const metadata = { title: "Draft" };

export default async function DraftListPage() {
  const event = await getCurrentEvent();
  if (!event) return <NoEventState />;
  const drafts = await listDrafts(event.id);

  const newLink = (
    <Link href="/admin/draft/novo" className={buttonVariants()}>
      <Plus aria-hidden /> Novo draft
    </Link>
  );

  return (
    <>
      <PageHeader eyebrow={event.name} title="Draft" description="Sorteio auditável dos times a partir dos aptos." actions={newLink} />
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
