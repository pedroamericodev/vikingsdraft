import Link from "next/link";
import { PositionStack } from "@/components/domain/position-badge";
import { RegistrationStatusBadge } from "@/components/domain/status-badge";
import { formatScore } from "@/domain/format";
import type { EvaluationSummary } from "@/domain/evaluation";
import type { RegistrationOption } from "@/server/services/evaluations";

/** Cabeçalho do jogador no form/detalhe: quem é, posições, status, média até aqui. */
export function PlayerHeader({ registration, summary }: { registration: RegistrationOption; summary: EvaluationSummary }) {
  return (
    <div className="mb-6 grid gap-4 border-y border-line py-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end">
      <div className="min-w-0">
        <Link href={`/admin/jogadores/${registration.id}`} className="vl-title block truncate text-4xl hover:text-brand-soft">
          {registration.nickname}
        </Link>
        {registration.name ? <div className="mt-1 truncate text-sm text-text-dim">{registration.name}</div> : null}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <PositionStack set={registration} />
          <RegistrationStatusBadge status={registration.status} />
        </div>
      </div>
      <div className="border-l border-line pl-4 sm:min-w-[112px]">
        <div className="font-display text-3xl leading-none font-bold tabular-nums text-brand-soft">{formatScore(summary.average, 2)}</div>
        <div className="mt-1 font-mono text-[9px] font-semibold tracking-[0.1em] text-text-dim uppercase">Média atual</div>
      </div>
      <div className="border-l border-line pl-4 sm:min-w-[112px]">
        <div className="font-display text-3xl leading-none font-bold tabular-nums">{summary.count}</div>
        <div className="mt-1 font-mono text-[9px] font-semibold tracking-[0.1em] text-text-dim uppercase">Avaliações</div>
      </div>
    </div>
  );
}
