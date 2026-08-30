"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pause, Play, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DraftStatus } from "@/domain/statuses";
import { finishDraftAction, pauseDraftAction, resumeDraftAction, startDraftAction } from "@/server/actions/draft";

export function DraftControls({ draftId, status, hasPending }: { draftId: string; status: DraftStatus; hasPending: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const run = (fn: () => Promise<{ ok: true; data: unknown } | { ok: false; error: string }>, success?: string) =>
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error);
      else {
        if (success) toast.success(success);
        router.refresh();
      }
    });

  if (status === "SETUP") {
    return (
      <Button disabled title="Precisa de 2+ times, ordem sorteada e pool com jogadores">
        <Play aria-hidden /> Iniciar draft
      </Button>
    );
  }
  if (status === "READY") {
    return (
      <Button disabled={pending} onClick={() => run(() => startDraftAction(draftId), "Draft iniciado.")}>
        <Play aria-hidden /> Iniciar draft
      </Button>
    );
  }
  if (status === "LIVE" || status === "PAUSED") {
    return (
      <>
        {status === "LIVE" ? (
          <Button variant="outline" disabled={pending} onClick={() => run(() => pauseDraftAction(draftId))}>
            <Pause aria-hidden /> Pausar
          </Button>
        ) : (
          <Button disabled={pending} onClick={() => run(() => resumeDraftAction(draftId))}>
            <Play aria-hidden /> Retomar
          </Button>
        )}
        <Button
          variant="destructive"
          disabled={pending || hasPending}
          title={hasPending ? "Confirme ou invalide o sorteio atual" : undefined}
          onClick={() => {
            if (!window.confirm("Finalizar o draft? Não será possível sortear depois.")) return;
            run(() => finishDraftAction(draftId), "Draft finalizado.");
          }}
        >
          <Square aria-hidden /> Finalizar
        </Button>
      </>
    );
  }
  return null;
}
