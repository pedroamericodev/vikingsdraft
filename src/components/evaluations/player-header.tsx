import Link from "next/link";
import { PositionStack } from "@/components/domain/position-badge";
import { RegistrationStatusBadge } from "@/components/domain/status-badge";
import { StatTile } from "@/components/admin/stat-tile";
import { formatScore } from "@/domain/format";
import type { EvaluationSummary } from "@/domain/evaluation";
import type { RegistrationOption } from "@/server/services/evaluations";

/** Cabeçalho do jogador no form/detalhe: quem é, posições, status, média até aqui. */
export function PlayerHeader({ registration, summary }: { registration: RegistrationOption; summary: EvaluationSummary }) {
  return (
    <div className="mb-6 grid gap-3 border border-line bg-bg-alt p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
      <div className="min-w-0">
        <Link href={`/admin/jogadores/${registration.id}`} className="vl-title block truncate text-3xl hover:text-brand-soft">
          {registration.nickname}
        </Link>
        {registration.name ? <div className="mt-1 truncate text-sm text-text-dim">{registration.name}</div> : null}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <PositionStack set={registration} />
          <RegistrationStatusBadge status={registration.status} />
        </div>
      </div>
      <StatTile value={formatScore(summary.average, 2)} label="Média atual" accent className="min-w-[120px]" />
      <StatTile value={summary.count} label="Avaliações" className="min-w-[120px]" />
    </div>
  );
}
