"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PositionStack } from "@/components/domain/position-badge";
import { RegistrationStatusBadge } from "@/components/domain/status-badge";
import { canTransition } from "@/domain/statuses";
import { formatScore } from "@/domain/format";
import { POSITION_SHORT } from "@/domain/positions";
import { rankingDecisionAction } from "@/server/actions/evaluations";
import { RANKING_DECISION_LABELS, RANKING_DECISIONS, type RankingDecision } from "@/domain/evaluation";
import type { RankingRow } from "@/server/services/ranking";

const DECISION_VARIANT: Record<RankingDecision, "default" | "outline" | "destructive"> = {
  SECOND_EVALUATION: "outline",
  RESERVE: "outline",
  REJECTED: "destructive",
};

function RankingDecisionControl({
  decisions,
  disabled,
  onDecide,
}: {
  decisions: RankingDecision[];
  disabled: boolean;
  onDecide: (decision: RankingDecision) => void;
}) {
  const [decision, setDecision] = useState<RankingDecision | "">("");

  if (decisions.length === 0) return <span className="text-xs text-text-faint">Sem ação</span>;

  return (
    <div className="flex justify-end gap-2">
      <select
        aria-label="Decisão de avaliação"
        className="h-8 max-w-32 border-b border-line bg-transparent px-1 text-[10px] font-semibold tracking-wider text-text uppercase outline-none focus-visible:border-brand"
        disabled={disabled}
        value={decision}
        onChange={(event) => setDecision(event.target.value as RankingDecision | "")}
      >
        <option value="">Decisão</option>
        {decisions.map((item) => (
          <option key={item} value={item}>
            {RANKING_DECISION_LABELS[item]}
          </option>
        ))}
      </select>
      <Button
        size="xs"
        variant={decision ? DECISION_VARIANT[decision] : "outline"}
        disabled={disabled || !decision}
        onClick={() => decision && onDecide(decision)}
        className="min-w-14 text-[10px] font-semibold tracking-wider uppercase"
      >
        Aplicar
      </Button>
    </div>
  );
}

export function RankingTable({ rows }: { rows: RankingRow[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function decide(ids: string[], newStatus: RankingDecision) {
    startTransition(async () => {
      const res = await rankingDecisionAction({ registrationIds: ids, newStatus });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const { changed, failed } = res.data;
      if (changed > 0) toast.success(`${changed} ${changed === 1 ? "inscrição atualizada" : "inscrições atualizadas"}: ${RANKING_DECISION_LABELS[newStatus]}.`);
      for (const f of failed) {
        const row = rows.find((r) => r.registrationId === f.id);
        toast.error(`${row?.player.nickname ?? f.id}: ${f.error}`);
      }
      router.refresh();
    });
  }

  return (
    <div className="border-y border-line">
      <Table>
        <TableHeader>
          <TableRow className="border-line">
            <TableHead className="w-10 text-right">#</TableHead>
            <TableHead>Jogador</TableHead>
            <TableHead>Posições</TableHead>
            <TableHead className="text-right">Partidas</TableHead>
            <TableHead className="text-right">Aval.</TableHead>
            <TableHead className="text-right">Média</TableHead>
            <TableHead className="text-right">Última</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Decisão</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={9} className="py-8 text-center text-text-faint">
                Nenhuma inscrição neste filtro.
              </TableCell>
            </TableRow>
          ) : (
            rows.map((r) => {
              const decisions = RANKING_DECISIONS.filter((d) => canTransition(r.status, d));
              return (
                <TableRow key={r.registrationId} className="border-line">
                  <TableCell className="text-right">
                    <span className={r.rank <= 3 ? "font-display text-2xl leading-none text-brand-soft" : "font-mono text-text-dim"}>{r.rank}</span>
                  </TableCell>
                  <TableCell>
                    <Link href={`/admin/jogadores/${r.registrationId}`} className="font-semibold hover:text-brand-soft">
                      {r.player.nickname}
                    </Link>
                    {r.player.name ? <span className="ml-2 hidden text-xs text-text-faint lg:inline">{r.player.name}</span> : null}
                  </TableCell>
                  <TableCell>
                    <PositionStack set={r} />
                  </TableCell>
                  <TableCell className="text-right font-mono">{r.matches}</TableCell>
                  <TableCell className="text-right font-mono">{r.evaluations}</TableCell>
                  <TableCell className="text-right font-mono text-base font-semibold text-brand-soft">
                    {formatScore(r.average, 2)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-text-dim">
                    {r.last ? `${formatScore(r.last.overall)}${r.last.positionPlayed ? ` ${POSITION_SHORT[r.last.positionPlayed]}` : ""}` : "—"}
                  </TableCell>
                  <TableCell>
                    <RegistrationStatusBadge status={r.status} />
                  </TableCell>
                  <TableCell>
                    <RankingDecisionControl decisions={decisions} disabled={pending} onDecide={(decision) => decide([r.registrationId], decision)} />
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  );
}
