"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Dices, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PositionStack } from "@/components/domain/position-badge";
import { POSITION_SHORT } from "@/domain/positions";
import type { DraftMode, DraftStatus } from "@/domain/statuses";
import type { BoardPick } from "@/server/services/draft";
import { confirmPickAction, drawPickAction, invalidatePickAction } from "@/server/actions/draft";
import { InvalidateDialog } from "./invalidate-dialog";

function newRequestId() {
  return crypto.randomUUID();
}

export function DrawCard({
  draftId,
  status,
  mode,
  pendingPick,
  currentTeamName,
  poolTotal,
}: {
  draftId: string;
  status: DraftStatus;
  mode: DraftMode;
  pendingPick: BoardPick | null;
  currentTeamName: string | null;
  poolTotal: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // Um requestId por "botão renderizado": duplo clique reaproveita o mesmo
  // pick no servidor; após cada resposta gera-se outro.
  const [requestId, setRequestId] = useState<string>(newRequestId);
  const [invalidating, setInvalidating] = useState(false);

  const draw = () =>
    startTransition(async () => {
      const res = await drawPickAction(draftId, requestId);
      setRequestId(newRequestId());
      if (!res.ok) toast.error(res.error);
      router.refresh();
    });

  const confirm = (pickId: string) =>
    startTransition(async () => {
      const res = await confirmPickAction(pickId);
      if (!res.ok) toast.error(res.error);
      else toast.success("Jogador confirmado.");
      router.refresh();
    });

  if (pendingPick) {
    return (
      <div className="relative flex min-h-[320px] flex-col justify-between overflow-hidden border border-brand/50 bg-[linear-gradient(200deg,rgba(46,123,255,0.16),rgba(0,0,0,0)_72%)] p-5">
        <div className="flex items-center justify-between gap-3">
          <span className="vl-eyebrow inline-flex items-center gap-2 text-brand-soft">
            <span className="h-1.5 w-1.5 bg-brand vl-pulse" aria-hidden />
            Jogador sorteado · pick #{pendingPick.pickNumber} · rodada {pendingPick.round}
          </span>
          <span className="vl-eyebrow">para {pendingPick.teamName}</span>
        </div>

        <div className="py-6">
          <div className="font-display text-[clamp(44px,6vw,88px)] leading-[0.88] font-extrabold uppercase text-balance">
            {pendingPick.nickname}
          </div>
          {pendingPick.name && pendingPick.name !== pendingPick.nickname ? (
            <div className="mt-2 text-sm text-text-dim">{pendingPick.name}</div>
          ) : null}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <PositionStack set={pendingPick.positions} className="[&>span]:h-7 [&>span]:px-2.5 [&>span]:text-xs" />
            {mode === "BALANCED" && pendingPick.assignedPosition ? (
              <span className="text-xs text-text-dim">
                encaixa como <span className="font-semibold text-brand-soft">{POSITION_SHORT[pendingPick.assignedPosition]}</span>
              </span>
            ) : null}
          </div>
          {pendingPick.seed ? (
            <div className="mt-3 font-mono text-[10px] text-text-faint">seed {pendingPick.seed}</div>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="lg" className="flex-1" disabled={pending} onClick={() => confirm(pendingPick.pickId)}>
            <Check aria-hidden /> Confirmar
          </Button>
          <Button size="lg" variant="outline" disabled={pending} onClick={() => setInvalidating(true)}>
            <X aria-hidden /> Invalidar
          </Button>
        </div>

        <InvalidateDialog
          key={pendingPick.pickId}
          open={invalidating}
          onOpenChange={setInvalidating}
          title="Invalidar sorteio"
          description={`${pendingPick.nickname} volta ao pool e ${pendingPick.teamName} sorteia de novo.`}
          confirmLabel="Invalidar"
          allowRemoveFromPool
          pending={pending}
          onSubmit={(value) =>
            startTransition(async () => {
              const res = await invalidatePickAction(pendingPick.pickId, value);
              if (!res.ok) toast.error(res.error);
              else {
                toast.success("Sorteio invalidado.");
                setInvalidating(false);
              }
              router.refresh();
            })
          }
        />
      </div>
    );
  }

  const canDraw = status === "LIVE" && poolTotal > 0 && currentTeamName != null;
  return (
    <div className="flex min-h-[150px] flex-wrap items-center justify-between gap-5 border border-line bg-bg-alt px-6 py-5">
      <div>
        <div className="vl-eyebrow">{status === "PAUSED" ? "Draft pausado" : "Próximo sorteio"}</div>
        <div className="mt-2 font-display text-[clamp(28px,3.5vw,48px)] leading-[0.9] font-extrabold uppercase">
          {currentTeamName ?? "—"}
        </div>
        <div className="mt-2 text-xs text-text-dim">
          {poolTotal} {poolTotal === 1 ? "jogador" : "jogadores"} no pool
        </div>
      </div>
      <div className="flex flex-col items-end gap-2">
        <Button size="lg" className="min-w-[220px]" disabled={!canDraw || pending} onClick={draw}>
          <Dices aria-hidden /> {pending ? "Sorteando..." : "Sortear"}
        </Button>
        {status === "PAUSED" ? <p className="text-xs text-text-faint">Retome o Draft para continuar.</p> : null}
        {status === "LIVE" && poolTotal === 0 ? (
          <p className="text-xs text-warn">Pool vazio. Finalize o draft.</p>
        ) : null}
      </div>
    </div>
  );
}
