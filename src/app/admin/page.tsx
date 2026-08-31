import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { NoEventState } from "@/components/admin/no-event-state";
import { SessionStatusBadge } from "@/components/domain/status-badge";
import { ProgressBar } from "@/components/dashboard/progress-bar";
import { PositionGrid } from "@/components/dashboard/position-grid";
import { PendencySummary } from "@/components/dashboard/pendency-table";
import { buttonVariants } from "@/components/ui/button";
import { EVENT_STATUS_LABELS } from "@/domain/statuses";
import { formatDate } from "@/domain/format";
import { getCurrentEvent } from "@/server/services/events";
import {
  countPendencies,
  getDashboardStats,
  getNextSession,
  getPendencies,
  getPositionStats,
} from "@/server/services/dashboard";

export const metadata = { title: "Painel" };

export default async function AdminHome() {
  const event = await getCurrentEvent();
  if (!event) return <NoEventState />;

  const [stats, positions, session, pendencies] = await Promise.all([
    getDashboardStats(event.id),
    getPositionStats(event.id),
    getNextSession(event.id),
    getPendencies(event.id),
  ]);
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
            <Link href="/admin/peneira" className={buttonVariants()}>
              Peneira
            </Link>
          </>
        }
      />

      <section className="border-y border-line" aria-label="Resumo de jogadores">
        <div className="grid gap-3 py-4 sm:grid-cols-3">
          <Metric value={stats.total} label="Inscritos" />
          <Metric value={stats.pending} label="Na fila" detail="Inscrito, confirmado ou aguardando" />
          <Metric value={stats.total - stats.inactive} label="Ativos no processo" accent />
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line py-2 text-xs text-text-dim">
          <span>{s.CONFIRMED} confirmados</span>
          <span>{s.TRYOUT_ACTIVE} em peneira</span>
          <span>{s.EVALUATED} avaliados</span>
          <span>{s.SECOND_EVALUATION} em 2ª avaliação</span>
          <span>{s.RESERVE} reservas</span>
          <span>{s.REJECTED} cortados</span>
          <span>{s.ABSENT} ausentes</span>
          <span>{s.WITHDRAWN} desistiram</span>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <div>
            <ProgressBar value={stats.evaluated} total={stats.total - stats.inactive} label="avaliados" />
          </div>

          <section>
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="vl-eyebrow">Por posição primária</h2>
              <span className="text-xs text-text-faint">Avaliados · pendentes · aptos</span>
            </div>
            <PositionGrid stats={positions} />
          </section>
        </div>

        <div className="space-y-6">
          <section className="border-y border-line py-3">
            <div className="vl-eyebrow">Próxima sessão</div>
            {session ? (
              <>
                <div className="mt-2 flex items-center gap-2">
                  <Link
                    href={`/admin/peneira/sessoes/${session.id}`}
                    className="font-display text-2xl leading-none font-extrabold uppercase hover:text-brand-soft"
                  >
                    {session.name}
                  </Link>
                  <SessionStatusBadge status={session.status} />
                </div>
                <div className="mt-2 text-sm text-text-dim">
                  {formatDate(session.date)}
                  {session.startTime ? ` · ${session.startTime}` : ""}
                </div>
                <div className="mt-3 flex gap-6">
                  <div>
                    <div className="font-display text-xl font-extrabold">{session.calledUp}</div>
                    <div className="text-[9px] font-semibold tracking-[0.16em] text-text-dim uppercase">Convocados</div>
                  </div>
                  <div>
                    <div className="font-display text-xl font-extrabold text-ok">{session.present}</div>
                    <div className="text-[9px] font-semibold tracking-[0.16em] text-text-dim uppercase">Presentes</div>
                  </div>
                </div>
                <Link href={`/admin/peneira/sessoes/${session.id}`} className={buttonVariants({ variant: "outline", className: "mt-4 w-full" })}>
                  Abrir sessão
                </Link>
              </>
            ) : (
              <>
                <p className="mt-2 text-sm text-text-dim">Nenhuma sessão planejada.</p>
                <Link href="/admin/peneira" className={buttonVariants({ variant: "outline", className: "mt-4 w-full" })}>
                  Ir para Peneira
                </Link>
              </>
            )}
          </section>

          <PendencySummary counts={countPendencies(pendencies)} />
        </div>
      </div>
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
