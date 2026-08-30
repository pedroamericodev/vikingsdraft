"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PositionBadge, PositionStack } from "@/components/domain/position-badge";
import { RegistrationStatusBadge } from "@/components/domain/status-badge";
import { EmptyState } from "@/components/admin/empty-state";
import { formatScore } from "@/domain/format";
import { POSITION_SHORT, type Position, type PositionLevel } from "@/domain/positions";
import type { RegistrationListRow } from "@/server/services/players";
import { bulkChangeRegistrationStatusAction } from "@/server/actions/players";
import { CallUpSheet, canCallUp, type OpenSession } from "./registration-actions";
import { RegistrationActions } from "./registration-actions";

const GROUP_LABEL: Record<PositionLevel, string> = { 1: "PRIMÁRIO", 2: "SECUNDÁRIO", 3: "TERCIÁRIO" };

type Group = { level: PositionLevel | null; label: string | null; rows: RegistrationListRow[] };

export function RegistrationsTable({
  rows,
  sessions,
  pos,
  grouped,
}: {
  rows: RegistrationListRow[];
  sessions: OpenSession[];
  /** Posição filtrada (mostra a coluna de nível). */
  pos: Position | null;
  /** Agrupar por nível (filtro "qualquer nível"). */
  grouped: boolean;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [callUpOpen, setCallUpOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  const groups = useMemo<Group[]>(() => {
    if (!grouped || !pos) return [{ level: null, label: null, rows }];
    const byLevel = new Map<PositionLevel, RegistrationListRow[]>();
    for (const r of rows) {
      if (r.filteredLevel === null) continue;
      byLevel.set(r.filteredLevel, [...(byLevel.get(r.filteredLevel) ?? []), r]);
    }
    return ([1, 2, 3] as const)
      .filter((l) => byLevel.has(l))
      .map((l) => ({ level: l, label: `${POSITION_SHORT[pos]} ${GROUP_LABEL[l]}`, rows: byLevel.get(l)! }));
  }, [rows, grouped, pos]);

  const selectedIds = rows.filter((r) => selected.has(r.id)).map((r) => r.id);
  const allSelected = rows.length > 0 && selectedIds.length === rows.length;

  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)));
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const bulk = (target: "CONFIRMED" | "DRAFT_ELIGIBLE", label: string) => {
    startTransition(async () => {
      const res = await bulkChangeRegistrationStatusAction(selectedIds, target);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const { changed, failed } = res.data;
      if (changed > 0) toast.success(`${label}: ${changed} alterado(s).`);
      if (failed.length > 0) toast.warning(`${failed.length} não alterado(s): ${failed[0].error}`);
      setSelected(new Set());
      router.refresh();
    });
  };

  if (rows.length === 0) {
    return <EmptyState title="Nenhum jogador" description="Nenhuma inscrição corresponde aos filtros." />;
  }

  const callUpIds = rows.filter((r) => selected.has(r.id) && canCallUp(r.status)).map((r) => r.id);
  const colSpan = 12 + (pos ? 1 : 0);

  return (
    <div className="flex flex-col gap-2">
      {selectedIds.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 border border-brand/40 bg-brand/10 px-3 py-2 text-sm">
          <span className="font-semibold">{selectedIds.length} selecionado(s)</span>
          <Button size="sm" variant="outline" onClick={() => bulk("CONFIRMED", "Confirmar")} disabled={pending}>
            Confirmar
          </Button>
          <Button size="sm" variant="outline" onClick={() => setCallUpOpen(true)} disabled={pending || callUpIds.length === 0}>
            Convocar{callUpIds.length !== selectedIds.length ? ` (${callUpIds.length})` : ""}
          </Button>
          <Button size="sm" onClick={() => bulk("DRAFT_ELIGIBLE", "Aprovar Draft")} disabled={pending}>
            Aprovar Draft
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())} disabled={pending}>
            Limpar
          </Button>
        </div>
      ) : null}

      {callUpOpen ? (
        <CallUpSheet
          open={callUpOpen}
          onOpenChange={setCallUpOpen}
          registrationIds={callUpIds}
          sessions={sessions}
          onDone={() => setSelected(new Set())}
        />
      ) : null}

      <div className="border border-line bg-bg-alt">
        <Table className="text-xs">
          <TableHeader>
            <TableRow className="border-line hover:bg-transparent">
              <TableHead className="w-8 pl-3">
                <Checkbox checked={allSelected} onCheckedChange={toggleAll} aria-label="Selecionar todos" />
              </TableHead>
              <TableHead className="vl-eyebrow h-9">Nickname</TableHead>
              <TableHead className="vl-eyebrow h-9">Nome</TableHead>
              {pos ? <TableHead className="vl-eyebrow h-9">Nível</TableHead> : null}
              <TableHead className="vl-eyebrow h-9">Posições</TableHead>
              <TableHead className="vl-eyebrow h-9">Discord</TableHead>
              <TableHead className="vl-eyebrow h-9">Status</TableHead>
              <TableHead className="vl-eyebrow h-9 text-right">Sess.</TableHead>
              <TableHead className="vl-eyebrow h-9 text-right">Part.</TableHead>
              <TableHead className="vl-eyebrow h-9 text-right">Aval.</TableHead>
              <TableHead className="vl-eyebrow h-9 text-right">Média</TableHead>
              <TableHead className="vl-eyebrow h-9">Time</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.map((g) => (
              <GroupRows key={g.level ?? "all"} group={g} colSpan={colSpan}>
                {g.rows.map((r) => (
                  <TableRow key={r.id} className="border-line" data-state={selected.has(r.id) ? "selected" : undefined}>
                    <TableCell className="pl-3">
                      <Checkbox
                        checked={selected.has(r.id)}
                        onCheckedChange={() => toggle(r.id)}
                        aria-label={`Selecionar ${r.nickname}`}
                      />
                    </TableCell>
                    <TableCell className="py-1.5">
                      <Link href={`/admin/jogadores/${r.id}`} className="font-semibold text-text hover:text-brand-soft">
                        {r.nickname}
                      </Link>
                    </TableCell>
                    <TableCell className="max-w-[160px] truncate py-1.5 text-text-dim">{r.name ?? "—"}</TableCell>
                    {pos ? (
                      <TableCell className="py-1.5">
                        {r.filteredLevel ? <PositionBadge position={pos} level={r.filteredLevel} /> : "—"}
                      </TableCell>
                    ) : null}
                    <TableCell className="py-1.5">
                      <PositionStack set={r.positions} />
                    </TableCell>
                    <TableCell className="py-1.5 font-mono text-text-dim">{r.discord ?? "—"}</TableCell>
                    <TableCell className="py-1.5">
                      <RegistrationStatusBadge status={r.status} />
                    </TableCell>
                    <TableCell className="py-1.5 text-right tabular-nums">{r.sessionCount}</TableCell>
                    <TableCell className="py-1.5 text-right tabular-nums">{r.matchCount}</TableCell>
                    <TableCell className="py-1.5 text-right tabular-nums">{r.evaluationCount}</TableCell>
                    <TableCell className="py-1.5 text-right font-semibold tabular-nums">
                      {formatScore(r.averageScore)}
                    </TableCell>
                    <TableCell className="py-1.5 text-text-dim">{r.finalTeam?.name ?? "—"}</TableCell>
                    <TableCell className="py-1 pr-2 text-right">
                      <RegistrationActions registrationId={r.id} status={r.status} sessions={sessions} />
                    </TableCell>
                  </TableRow>
                ))}
              </GroupRows>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function GroupRows({ group, colSpan, children }: { group: Group; colSpan: number; children: React.ReactNode }) {
  return (
    <>
      {group.label ? (
        <TableRow className="border-line bg-black/30 hover:bg-black/30">
          <TableCell colSpan={colSpan} className="py-1.5 pl-3">
            <span className="font-display text-sm font-extrabold tracking-wide text-brand-soft uppercase">
              {group.label} ({group.rows.length})
            </span>
          </TableCell>
        </TableRow>
      ) : null}
      {children}
    </>
  );
}
