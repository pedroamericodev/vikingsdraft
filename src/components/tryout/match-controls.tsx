"use client";

import { useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ToneBadge } from "@/components/domain/status-badge";
import { formatDateTime } from "@/domain/format";
import {
  deleteMatchAction,
  endMatchAction,
  reopenMatchAction,
  startMatchAction,
  updateMatchAction,
} from "@/server/actions/matches";
import type { MatchLineup } from "@/server/services/matches";

function toScore(raw: FormDataEntryValue | null): number | null {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isInteger(n) ? n : null;
}

export function MatchControls({ match, sessionId }: { match: MatchLineup; sessionId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await updateMatchAction(match.id, {
        name: String(fd.get("name") ?? ""),
        teamAName: String(fd.get("teamAName") ?? ""),
        teamBName: String(fd.get("teamBName") ?? ""),
        scoreA: toScore(fd.get("scoreA")),
        scoreB: toScore(fd.get("scoreB")),
        notes: String(fd.get("notes") ?? ""),
      });
      if (!res.ok) toast.error(res.error);
      else toast.success("Partida salva.");
    });
  }

  function run(fn: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error);
    });
  }

  function remove() {
    if (!confirm("Excluir esta partida e sua escalação?")) return;
    startTransition(async () => {
      const res = await deleteMatchAction(match.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      router.push(`/admin/peneira/sessoes/${sessionId}?tab=partidas`);
    });
  }

  const state = match.endedAt ? "ended" : match.startedAt ? "running" : "idle";

  return (
    <form onSubmit={save} className="border-y border-line bg-bg-alt py-3 sm:px-3" key={match.id}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-1">
          <div className="vl-eyebrow">Controle de partida</div>
        </div>
        <Input name="name" defaultValue={match.name ?? ""} placeholder="Nome da partida" maxLength={80} className="w-48 font-semibold" aria-label="Nome da partida" />
        {state === "idle" ? <ToneBadge tone="neutral">Aguardando início</ToneBadge> : null}
        {state === "running" ? <ToneBadge tone="info">Ao vivo · {formatDateTime(match.startedAt)}</ToneBadge> : null}
        {state === "ended" ? <ToneBadge tone="ok">Encerrada · {formatDateTime(match.endedAt)}</ToneBadge> : null}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {state === "idle" ? (
            <Button type="button" size="sm" disabled={pending} onClick={() => run(() => startMatchAction(match.id))}>
              Iniciar partida
            </Button>
          ) : null}
          {state !== "ended" ? (
            <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(() => endMatchAction(match.id))}>
              Encerrar partida
            </Button>
          ) : (
            <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(() => reopenMatchAction(match.id))}>
              Reabrir
            </Button>
          )}
          <Button type="button" size="sm" variant="destructive" disabled={pending} onClick={remove}>
            Excluir
          </Button>
        </div>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto_1fr]">
        <div className="flex items-center gap-2">
          <Input name="teamAName" defaultValue={match.teamAName} maxLength={40} aria-label="Nome do time A" />
          <Input name="scoreA" type="number" min={0} max={99} defaultValue={match.scoreA ?? ""} placeholder="—" className="w-16 text-center font-mono" aria-label="Placar do time A" />
        </div>
        <div className="hidden items-center justify-center font-display text-lg font-extrabold text-text-faint md:flex">×</div>
        <div className="flex items-center gap-2">
          <Input name="scoreB" type="number" min={0} max={99} defaultValue={match.scoreB ?? ""} placeholder="—" className="w-16 text-center font-mono" aria-label="Placar do time B" />
          <Input name="teamBName" defaultValue={match.teamBName} maxLength={40} aria-label="Nome do time B" />
        </div>
      </div>

      <div className="mt-3 flex items-end gap-2">
        <Textarea name="notes" defaultValue={match.notes ?? ""} rows={2} placeholder="Notas internas da partida" className="min-h-0" aria-label="Notas internas" />
        <Button type="submit" size="sm" variant="outline" disabled={pending}>
          Salvar
        </Button>
      </div>
    </form>
  );
}
