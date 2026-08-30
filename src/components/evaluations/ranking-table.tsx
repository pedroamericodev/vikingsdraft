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
  DRAFT_ELIGIBLE: "default",
  RESERVE: "outline",
  REJECTED: "destructive",
};

export function RankingTable({ rows }: { rows: RankingRow[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const approvable = rows.filter((r) => canTransition(r.status, "DRAFT_ELIGIBLE")).map((r) => r.registrationId);
  const selectedApprovable = approvable.filter((id) => selected.has(id));
  const allSelected = approvable.length > 0 && selectedApprovable.length === approvable.length;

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
      setSelected(new Set());
      router.refresh();
    });
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border border-line bg-bg-alt px-3 py-2 text-xs text-text-dim">
        <span>
          {selectedApprovable.length > 0
            ? `${selectedApprovable.length} selecionada(s) para aprovação em lote`
            : "Selecione linhas para aprovar em lote (só quem pode ir para Apto ao Draft)."}
        </span>
        <Button
          size="sm"
          disabled={pending || selectedApprovable.length === 0}
          onClick={() => decide(selectedApprovable, "DRAFT_ELIGIBLE")}
        >
          Aprovar Draft ({selectedApprovable.length})
        </Button>
      </div>

      <Table>
        <TableHeader>
          <TableRow className="border-line">
            <TableHead className="w-8">
              <input
                type="checkbox"
                aria-label="Selecionar todas as aprováveis"
                className="size-4 accent-brand"
                checked={allSelected}
                disabled={pending || approvable.length === 0}
                onChange={(e) => setSelected(e.target.checked ? new Set(approvable) : new Set())}
              />
            </TableHead>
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
              <TableCell colSpan={10} className="py-8 text-center text-text-faint">
                Nenhuma inscrição neste filtro.
              </TableCell>
            </TableRow>
          ) : (
            rows.map((r) => {
              const decisions = RANKING_DECISIONS.filter((d) => canTransition(r.status, d));
              const selectable = approvable.includes(r.registrationId);
              return (
                <TableRow key={r.registrationId} className="border-line">
                  <TableCell>
                    <input
                      type="checkbox"
                      aria-label={`Selecionar ${r.player.nickname}`}
                      className="size-4 accent-brand disabled:opacity-30"
                      checked={selected.has(r.registrationId)}
                      disabled={pending || !selectable}
                      onChange={() => toggle(r.registrationId)}
                    />
                  </TableCell>
                  <TableCell className="text-right font-mono text-text-dim">{r.rank}</TableCell>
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
                    <div className="flex justify-end gap-1">
                      {decisions.map((d) => (
                        <Button
                          key={d}
                          size="xs"
                          variant={DECISION_VARIANT[d]}
                          disabled={pending}
                          onClick={() => decide([r.registrationId], d)}
                          className="text-[10px] font-semibold tracking-wider uppercase"
                        >
                          {RANKING_DECISION_LABELS[d]}
                        </Button>
                      ))}
                    </div>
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
