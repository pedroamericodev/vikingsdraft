import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, Plug } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { NoEventState } from "@/components/admin/no-event-state";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DraftStatusBadge } from "@/components/domain/status-badge";
import { PositionStack } from "@/components/domain/position-badge";
import { POSITION_SHORT } from "@/domain/positions";
import { getCurrentEvent } from "@/server/services/events";
import { getDraftResult } from "@/server/services/draft";

export const metadata = { title: "Resultado do draft" };

export default async function DraftResultPage({ params }: PageProps<"/admin/draft/[id]/resultado">) {
  const { id } = await params;
  const event = await getCurrentEvent();
  if (!event) return <NoEventState />;
  const result = await getDraftResult(id);
  if (!result || result.draft.eventId !== event.id) notFound();

  const { draft, teams } = result;
  const total = teams.reduce((s, t) => s + t.players.length, 0);

  return (
    <>
      <PageHeader
        eyebrow={`${event.name} · Draft`}
        title={`Resultado · ${draft.name}`}
        description={`${teams.length} times · ${total} jogadores confirmados`}
        actions={
          <>
            <Link href={`/admin/draft/${draft.id}`} className={buttonVariants({ variant: "ghost" })}>
              <ArrowLeft aria-hidden /> Condução
            </Link>
            {draft.status === "FINISHED" ? (
              <>
                <a href={`/api/admin/drafts/${draft.id}/export?format=csv`} className={buttonVariants({ variant: "outline" })}>
                  <Download aria-hidden /> Exportar CSV
                </a>
                <a href={`/api/admin/drafts/${draft.id}/export?format=json`} className={buttonVariants({ variant: "outline" })}>
                  <Download aria-hidden /> Exportar JSON
                </a>
                <Link href={`/admin/integracoes?draftId=${draft.id}`} className={buttonVariants()}>
                  <Plug aria-hidden /> Disponibilizar para ProClubsFC
                </Link>
              </>
            ) : null}
          </>
        }
      />

      <div className="mb-4 flex items-center gap-3">
        <DraftStatusBadge status={draft.status} />
        {draft.status !== "FINISHED" ? (
          <span className="text-xs text-warn">Draft ainda não finalizado: resultado parcial.</span>
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {teams.map((team) => (
          <section key={team.id} className="border border-line bg-bg-alt">
            <header className="flex items-baseline gap-3 border-b border-line px-4 py-3">
              <span className="font-display text-3xl leading-none font-extrabold text-text-dim">{team.draftOrder ?? "—"}</span>
              <div className="min-w-0 flex-1">
                <div className="font-display text-xl leading-none font-bold uppercase">
                  {team.name}
                  {team.shortName ? <span className="ml-2 font-mono text-xs text-text-dim">{team.shortName}</span> : null}
                </div>
                {team.captain ? <div className="mt-1 text-xs text-text-faint">Capitão: {team.captain}</div> : null}
              </div>
              <span className="font-mono text-sm text-text-dim">{team.players.length}</span>
            </header>
            {team.players.length === 0 ? (
              <p className="px-4 py-3 text-sm text-text-dim">Sem jogadores.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">#</TableHead>
                    <TableHead>Nick</TableHead>
                    <TableHead>Nome</TableHead>
                    <TableHead>Posições</TableHead>
                    {draft.mode === "BALANCED" ? <TableHead>Encaixe</TableHead> : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {team.players.map((p) => (
                    <TableRow key={p.registrationId}>
                      <TableCell className="font-mono text-xs text-text-faint">{p.pickNumber}</TableCell>
                      <TableCell className="font-semibold">{p.player.nickname}</TableCell>
                      <TableCell className="text-text-dim">{p.player.name ?? "—"}</TableCell>
                      <TableCell>
                        <PositionStack set={p.positions} />
                      </TableCell>
                      {draft.mode === "BALANCED" ? (
                        <TableCell className="font-mono text-xs text-brand-soft">
                          {p.assignedPosition ? POSITION_SHORT[p.assignedPosition] : "—"}
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
