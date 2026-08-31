import Link from "next/link";
import { Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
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
        <section aria-label="Sessões de peneira" className="divide-y divide-line border-y border-line">
          {sessions.map((s) => (
            <Link
              key={s.id}
              href={`/admin/peneira/sessoes/${s.id}`}
              className="group grid gap-x-5 gap-y-3 px-1 py-4 transition-colors hover:bg-surface-hover sm:grid-cols-[8.5rem_minmax(0,1fr)_auto] sm:items-center sm:px-3"
            >
              <div className="flex items-baseline gap-2 font-mono text-xs text-text-dim sm:block">
                <span className="block text-text">{formatDate(s.date)}</span>
                <span>{s.startTime ?? "Horário a definir"}</span>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate font-semibold group-hover:text-brand-soft">{s.name}</span>
                  <SessionStatusBadge status={s.status} />
                </div>
                <div className="mt-1 flex flex-wrap gap-x-3 font-mono text-[10px] tracking-wide text-text-faint uppercase">
                  <span>{s.called} convocados</span>
                  <span className="text-ok">{s.present} presentes</span>
                  <span className="text-danger">{s.absent} ausentes</span>
                  <span>{s.pending} pendentes</span>
                </div>
              </div>
              <span className="font-mono text-xs text-text-dim sm:text-right">{s.matches} partida{s.matches === 1 ? "" : "s"}</span>
            </Link>
          ))}
        </section>
      )}
    </div>
  );
}
