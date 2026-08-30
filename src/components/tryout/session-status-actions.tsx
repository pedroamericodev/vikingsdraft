"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { SessionStatus } from "@/domain/statuses";
import { setSessionStatusAction } from "@/server/actions/sessions";

const LABELS: Record<SessionStatus, string> = {
  PLANNED: "Restaurar",
  CHECK_IN: "Iniciar check-in",
  RUNNING: "Iniciar sessão",
  FINISHED: "Encerrar",
  CANCELLED: "Cancelar sessão",
};

export function SessionStatusActions({
  sessionId,
  status,
  targets,
}: {
  sessionId: string;
  status: SessionStatus;
  targets: readonly SessionStatus[];
}) {
  const [pending, startTransition] = useTransition();

  function go(target: SessionStatus) {
    if (target === "CANCELLED" && !confirm("Cancelar esta sessão? A convocação é mantida, mas a sessão sai do fluxo.")) return;
    startTransition(async () => {
      const res = await setSessionStatusAction(sessionId, target);
      if (!res.ok) toast.error(res.error);
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {targets.map((t) => (
        <Button
          key={t}
          size="sm"
          variant={t === "CANCELLED" ? "destructive" : t === "FINISHED" || t === "PLANNED" ? "outline" : "default"}
          disabled={pending}
          onClick={() => go(t)}
        >
          {t === "RUNNING" && status === "FINISHED" ? "Reabrir" : LABELS[t]}
        </Button>
      ))}
    </div>
  );
}
