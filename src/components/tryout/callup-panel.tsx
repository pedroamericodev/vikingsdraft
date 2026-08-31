"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/admin/empty-state";
import { PositionBadge, PositionStack } from "@/components/domain/position-badge";
import { AttendanceBadge, RegistrationStatusBadge } from "@/components/domain/status-badge";
import { LEVEL_LABELS, positionLevel, type Position } from "@/domain/positions";
import { callUpAction, removeFromSessionAction } from "@/server/actions/sessions";
import type { CallableRegistration, SessionPlayerRow } from "@/server/services/sessions";

const checkboxClass = "size-4 cursor-pointer accent-brand";

export function CallupPanel({
  sessionId,
  callable,
  called,
  position,
  filtered,
  canCallUp,
}: {
  sessionId: string;
  callable: CallableRegistration[];
  called: SessionPlayerRow[];
  position: Position | null;
  filtered: boolean;
  canCallUp: boolean;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();

  function callUp(ids: string[]) {
    startTransition(async () => {
      const res = await callUpAction(sessionId, ids);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setSelected(new Set());
      const { created, skipped } = res.data;
      if (skipped.length > 0) toast.warning(`${created} convocado(s); ${skipped.length} ignorado(s): ${skipped[0].reason}`);
      else toast.success(`${created} convocado(s).`);
    });
  }

  function remove(registrationId: string) {
    startTransition(async () => {
      const res = await removeFromSessionAction(sessionId, registrationId);
      if (!res.ok) toast.error(res.error);
    });
  }

  const allSelected = callable.length > 0 && callable.every((r) => selected.has(r.id));
  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(callable.map((r) => r.id)));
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
    <div className="grid gap-8 xl:grid-cols-2">
      <section className="min-w-0">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <div className="vl-eyebrow">
              Disponíveis <span className="font-mono text-text-faint">{callable.length}</span>
            </div>
            <p className="mt-1 text-xs text-text-faint">Selecione a lista para esta sessão.</p>
          </div>
          <Button size="sm" disabled={pending || selected.size === 0 || !canCallUp} onClick={() => callUp([...selected])}>
            Convocar selecionados ({selected.size})
          </Button>
        </div>
        {!canCallUp ? <p className="mb-2 text-xs text-warn">Sessão encerrada ou cancelada: convocação bloqueada.</p> : null}
        {callable.length === 0 ? (
          <EmptyState
            title="Ninguém disponível"
            description={filtered ? "Nenhuma inscrição bate com o filtro." : "Todas as inscrições ativas já estão convocadas."}
          />
        ) : (
          <div className="border-y border-line">
            <Table>
              <TableHeader>
                <TableRow className="border-line hover:bg-transparent">
                  <TableHead className="w-8">
                    <input type="checkbox" className={checkboxClass} checked={allSelected} onChange={toggleAll} aria-label="Selecionar todos" />
                  </TableHead>
                  <TableHead>Jogador</TableHead>
                  <TableHead>Posições</TableHead>
                  {position ? <TableHead>Nível</TableHead> : null}
                  <TableHead>Status</TableHead>
                  <TableHead className="w-24" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {callable.map((r) => {
                  const level = position ? positionLevel(r.positions, position) : null;
                  return (
                    <TableRow key={r.id} className="border-line">
                      <TableCell>
                        <input
                          type="checkbox"
                          className={checkboxClass}
                          checked={selected.has(r.id)}
                          onChange={() => toggle(r.id)}
                          aria-label={`Selecionar ${r.nickname}`}
                        />
                      </TableCell>
                      <TableCell>
                        <div className="font-semibold">{r.nickname}</div>
                        <div className="text-xs text-text-faint">{[r.name, r.discord].filter(Boolean).join(" · ") || "—"}</div>
                      </TableCell>
                      <TableCell>
                        <PositionStack set={r.positions} />
                      </TableCell>
                      {position ? (
                        <TableCell>
                          {level ? (
                            <span className="inline-flex items-center gap-1.5">
                              <PositionBadge position={position} level={level} />
                              <span className="text-[10px] tracking-wider text-text-dim uppercase">{LEVEL_LABELS[level]}</span>
                            </span>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                      ) : null}
                      <TableCell>
                        <RegistrationStatusBadge status={r.status} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="xs" variant="outline" disabled={pending || !canCallUp} onClick={() => callUp([r.id])}>
                          Convocar
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </section>

      <section className="min-w-0">
        <div className="mb-3 flex h-9 items-center">
          <div>
            <div className="vl-eyebrow">
              Convocados <span className="font-mono text-text-faint">{called.length}</span>
            </div>
            <p className="mt-1 text-xs text-text-faint">Prontos para registrar presença.</p>
          </div>
        </div>
        {called.length === 0 ? (
          <EmptyState title="Sem convocados" description="Selecione jogadores na lista ao lado." />
        ) : (
          <div className="border-y border-line">
            <Table>
              <TableHeader>
                <TableRow className="border-line hover:bg-transparent">
                  <TableHead>Jogador</TableHead>
                  <TableHead>Posições</TableHead>
                  <TableHead>Presença</TableHead>
                  <TableHead className="text-right">Partidas</TableHead>
                  <TableHead className="w-24" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {called.map((p) => (
                  <TableRow key={p.id} className="border-line">
                    <TableCell>
                      <div className="font-semibold">{p.nickname}</div>
                      <div className="text-xs text-text-faint">{[p.name, p.discord].filter(Boolean).join(" · ") || "—"}</div>
                    </TableCell>
                    <TableCell>
                      <PositionStack set={p.positions} />
                    </TableCell>
                    <TableCell>
                      <AttendanceBadge attendance={p.attendance} />
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">{p.matchesInSession}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="xs"
                        variant="ghost"
                        disabled={pending || p.matchesInSession > 0}
                        title={p.matchesInSession > 0 ? "Escalado em partida desta sessão" : "Remover da convocação"}
                        onClick={() => remove(p.registrationId)}
                      >
                        Remover
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </div>
  );
}
