"use client";

import { useMemo, useOptimistic, useState, useTransition } from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/admin/empty-state";
import { PositionStack } from "@/components/domain/position-badge";
import { RegistrationStatusBadge } from "@/components/domain/status-badge";
import { INACTIVE_REGISTRATION_STATUSES, type Attendance } from "@/domain/statuses";
import { markAbsentFromProcessAction, setAttendanceAction } from "@/server/actions/sessions";
import type { SessionPlayerRow } from "@/server/services/sessions";

type Update = { registrationId: string; attendance: Attendance };

function normalize(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

export function CheckinList({ sessionId, players }: { sessionId: string; players: SessionPlayerRow[] }) {
  const [rows, applyOptimistic] = useOptimistic(players, (state: SessionPlayerRow[], u: Update) =>
    state.map((p) => (p.registrationId === u.registrationId ? { ...p, attendance: u.attendance } : p)),
  );
  const [q, setQ] = useState("");
  const [onlyPending, setOnlyPending] = useState(false);
  const [, startTransition] = useTransition();

  const counts = useMemo(() => {
    const c = { present: 0, absent: 0, pending: 0 };
    for (const p of rows) {
      if (p.attendance === "PRESENT") c.present++;
      else if (p.attendance === "ABSENT") c.absent++;
      else c.pending++;
    }
    return c;
  }, [rows]);

  const visible = useMemo(() => {
    const nq = normalize(q.trim());
    return rows.filter((p) => {
      if (onlyPending && p.attendance !== "PENDING") return false;
      if (!nq) return true;
      return [p.nickname, p.name ?? "", p.discord ?? ""].some((v) => normalize(v).includes(nq));
    });
  }, [rows, q, onlyPending]);

  // Clicar no botão já ativo volta para PENDENTE (desfaz um clique errado).
  function set(p: SessionPlayerRow, target: Attendance) {
    const attendance: Attendance = p.attendance === target ? "PENDING" : target;
    startTransition(async () => {
      applyOptimistic({ registrationId: p.registrationId, attendance });
      const res = await setAttendanceAction(sessionId, p.registrationId, attendance);
      if (!res.ok) toast.error(`${p.nickname}: ${res.error}`);
    });
  }

  function absentFromProcess(p: SessionPlayerRow) {
    if (!confirm(`Marcar ${p.nickname} como AUSENTE DO PROCESSO? A inscrição sai da peneira (status Ausente).`)) return;
    startTransition(async () => {
      applyOptimistic({ registrationId: p.registrationId, attendance: "ABSENT" });
      const res = await markAbsentFromProcessAction(sessionId, p.registrationId);
      if (!res.ok) toast.error(`${p.nickname}: ${res.error}`);
      else toast.success(`${p.nickname} marcado como ausente do processo.`);
    });
  }

  if (players.length === 0) {
    return <EmptyState title="Sem jogadores" description="Os jogadores ativos entram automaticamente quando a sessão é criada." />;
  }

  return (
    <div>
      <div className="sticky top-[96px] z-10 mb-3 flex flex-wrap items-center gap-3 border-y border-line bg-bg-alt px-1 py-2.5 sm:px-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-text-faint" aria-hidden />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar jogador"
            className="w-64 pl-7"
            autoFocus
            aria-label="Buscar jogador"
          />
        </div>
        <label className="flex cursor-pointer items-center gap-1.5 text-xs text-text-dim select-none">
          <input type="checkbox" className="size-4 accent-brand" checked={onlyPending} onChange={(e) => setOnlyPending(e.target.checked)} />
          Só pendentes
        </label>
        <div className="ml-auto flex items-center gap-3 font-mono text-xs sm:gap-4 sm:border-l sm:border-line sm:pl-4">
          <span className="text-ok">
            {counts.present} <span className="text-text-faint">presentes</span>
          </span>
          <span className="text-danger">
            {counts.absent} <span className="text-text-faint">ausentes</span>
          </span>
          <span className="text-text">
            {counts.pending} <span className="text-text-faint">pendentes</span>
          </span>
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="px-2 py-6 text-center text-sm text-text-dim">Nenhum jogador bate com a busca.</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {visible.map((p) => {
            const inactive = INACTIVE_REGISTRATION_STATUSES.includes(p.status);
            return (
              <li
                key={p.id}
                className={cn(
                  "flex items-center gap-3 px-1 py-2 sm:px-3",
                  p.attendance === "PRESENT" && "bg-ok/5",
                  p.attendance === "ABSENT" && "bg-danger/5",
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-semibold">{p.nickname}</span>
                    {p.name && p.name !== p.nickname ? <span className="truncate text-xs text-text-faint">{p.name}</span> : null}
                    {inactive ? <RegistrationStatusBadge status={p.status} /> : null}
                  </div>
                  <PositionStack set={p.positions} className="mt-1" />
                </div>
                <div className="flex flex-none items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => set(p, "PRESENT")}
                    aria-pressed={p.attendance === "PRESENT"}
                    className={cn(
                      "h-10 min-w-24 border px-3 text-[11px] font-bold tracking-[0.14em] uppercase transition-colors",
                      p.attendance === "PRESENT"
                        ? "border-ok bg-ok text-black"
                        : "border-line-strong text-text-dim hover:border-ok hover:text-ok",
                    )}
                  >
                    Presente
                  </button>
                  <button
                    type="button"
                    onClick={() => set(p, "ABSENT")}
                    aria-pressed={p.attendance === "ABSENT"}
                    className={cn(
                      "h-10 min-w-24 border px-3 text-[11px] font-bold tracking-[0.14em] uppercase transition-colors",
                      p.attendance === "ABSENT"
                        ? "border-danger bg-danger text-black"
                        : "border-line-strong text-text-dim hover:border-danger hover:text-danger",
                    )}
                  >
                    Ausente
                  </button>
                  <Button
                    size="xs"
                    variant="ghost"
                    className="text-text-faint hover:text-danger"
                    title="Ausente do processo: muda o status da inscrição para Ausente"
                    disabled={inactive}
                    onClick={() => absentFromProcess(p)}
                  >
                    Fora do processo
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
