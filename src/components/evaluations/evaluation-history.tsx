import Link from "next/link";
import { cn } from "@/lib/utils";
import { formatScore } from "@/domain/format";
import { formatEvaluationLine, summarizeEvaluations } from "@/domain/evaluation";

export type EvaluationHistoryItem = {
  id: string;
  sessionName: string | null;
  positionPlayed: string | null;
  overall: number;
  createdAt: Date | string;
  isSecond?: boolean;
  deletedAt?: Date | string | null;
};

/**
 * Histórico compacto por jogador: "Sessão 1 · VOL · 7,7" por linha + média.
 * Server component sem estado; aceita a lista crua (avaliações excluídas são
 * ignoradas). `linkTo` (default true) faz cada linha apontar para o detalhe.
 */
export function EvaluationHistory({
  evaluations,
  linkTo = true,
  className,
}: {
  evaluations: EvaluationHistoryItem[];
  linkTo?: boolean;
  className?: string;
}) {
  const active = evaluations
    .filter((e) => !e.deletedAt)
    .slice()
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const summary = summarizeEvaluations(active);

  if (active.length === 0) {
    return <p className={cn("text-sm text-text-faint", className)}>Sem avaliações.</p>;
  }

  return (
    <div className={cn("text-sm", className)}>
      <ul className="divide-y divide-line border border-line">
        {active.map((e) => {
          const line = formatEvaluationLine(e);
          const content = (
            <span className="flex items-center justify-between gap-3 px-3 py-1.5">
              <span className="font-mono text-[13px]">{line}</span>
              {e.isSecond ? <span className="vl-eyebrow text-warn">2ª</span> : null}
            </span>
          );
          return (
            <li key={e.id}>
              {linkTo ? (
                <Link href={`/admin/avaliacoes/${e.id}`} className="block hover:bg-surface-hover">
                  {content}
                </Link>
              ) : (
                content
              )}
            </li>
          );
        })}
      </ul>
      <div className="mt-1.5 flex items-center justify-between px-3 text-xs text-text-dim">
        <span>
          {summary.count} {summary.count === 1 ? "avaliação" : "avaliações"}
        </span>
        <span>
          Média <span className="font-mono text-base font-semibold text-brand-soft">{formatScore(summary.average, 2)}</span>
        </span>
      </div>
    </div>
  );
}
