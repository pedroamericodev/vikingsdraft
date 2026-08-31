import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { NoEventState } from "@/components/admin/no-event-state";
import { buttonVariants } from "@/components/ui/button";
import { EVENT_STATUS_LABELS } from "@/domain/statuses";
import { getCurrentEvent } from "@/server/services/events";
import { getDashboardStats } from "@/server/services/dashboard";

export const metadata = { title: "Painel" };

export default async function AdminHome() {
  const event = await getCurrentEvent();
  if (!event) return <NoEventState />;

  const stats = await getDashboardStats(event.id);
  const s = stats.byStatus;

  return (
    <div>
      <PageHeader
        eyebrow={`${event.name} · ${EVENT_STATUS_LABELS[event.status]}`}
        title="Painel"
        actions={
          <>
            <Link href="/admin/jogadores" className={buttonVariants({ variant: "outline" })}>
              Jogadores
            </Link>
            <Link href="/admin/draft" className={buttonVariants()}>
              Draft
            </Link>
          </>
        }
      />

      <section className="border-y border-line" aria-label="Resumo de jogadores">
        <div className="grid gap-3 py-4 sm:grid-cols-3">
          <Metric value={stats.total} label="Inscritos" />
          <Metric value={stats.total - stats.inactive} label="Elegíveis para o draft" accent />
          <Metric value={stats.inactive} label="Inativos" />
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line py-2 text-xs text-text-dim">
          <span>{s.RESERVE} reservas</span>
          <span>{s.REJECTED} cortados</span>
          <span>{s.ABSENT} ausentes</span>
          <span>{s.WITHDRAWN} desistiram</span>
        </div>
      </section>

      <section className="mt-6 border-y border-line py-5">
        <h2 className="vl-eyebrow">Operação</h2>
        <p className="mt-2 max-w-2xl text-sm text-text-dim">
          Todos os inscritos ativos ficam disponíveis para a montagem dos times no Draft.
        </p>
        <Link href="/admin/draft" className={buttonVariants({ className: "mt-4" })}>
          Abrir Draft
        </Link>
      </section>
    </div>
  );
}

function Metric({ value, label, detail, accent = false }: { value: number; label: string; detail?: string; accent?: boolean }) {
  return (
    <div className="border-l-2 border-line-strong pl-3 first:border-brand">
      <div className={`font-display text-4xl leading-none font-extrabold tabular-nums ${accent ? "text-brand-soft" : "text-text"}`}>{value}</div>
      <div className="mt-1 vl-eyebrow">{label}</div>
      {detail ? <div className="mt-1 text-[11px] text-text-faint">{detail}</div> : null}
    </div>
  );
}
