import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { NoEventState } from "@/components/admin/no-event-state";
import { StatTile } from "@/components/admin/stat-tile";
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

      <div className="grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-4 lg:grid-cols-6">
        <StatTile value={stats.total} label="Total inscritos" className="border-0" />
        <StatTile value={s.CONFIRMED} label="Confirmados" className="border-0" />
        <StatTile value={stats.pending} label="Pendentes" hint="Inscrito + confirmado + aguardando" className="border-0" />
        <StatTile value={s.TRYOUT_ACTIVE} label="Em peneira" className="border-0" />
        <StatTile value={s.EVALUATED} label="Avaliados" className="border-0" />
        <StatTile value={s.SECOND_EVALUATION} label="2ª avaliação" className="border-0" />
        <StatTile value={s.DRAFT_ELIGIBLE} label="Aptos ao Draft" accent className="border-0" />
        <StatTile value={s.RESERVE} label="Reserva" className="border-0" />
        <StatTile value={s.REJECTED} label="Cortados" className="border-0" />
        <StatTile value={s.ABSENT} label="Ausentes" className="border-0" />
        <StatTile value={s.WITHDRAWN} label="Desistiram" className="border-0" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <ProgressBar value={stats.evaluated} total={stats.total - stats.inactive} label="avaliados" />
            <ProgressBar value={s.DRAFT_ELIGIBLE} total={stats.total - stats.inactive} label="aptos ao Draft" />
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
          <section className="border border-line bg-bg-alt px-4 py-3">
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
