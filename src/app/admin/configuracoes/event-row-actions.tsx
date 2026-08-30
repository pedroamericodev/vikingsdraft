"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EVENT_STATUSES, EVENT_STATUS_LABELS, type EventStatus } from "@/domain/statuses";
import { selectEventAction, updateEventStatusAction } from "@/server/actions/events";

// Exports nomeados: um objeto de componentes não atravessa a fronteira RSC
// (client reference não expõe propriedades aninhadas).
export function EventStatusSelect({ eventId, status }: { eventId: string; status: EventStatus }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <select
      aria-label="Status do evento"
      className="h-8 border border-line-strong bg-bg px-2 text-xs font-semibold tracking-wide uppercase outline-none focus-visible:border-brand disabled:opacity-60"
      value={status}
      disabled={pending}
      onChange={(e) => {
        const next = e.target.value;
        startTransition(async () => {
          const res = await updateEventStatusAction(eventId, next);
          if (!res.ok) {
            toast.error(res.error);
            return;
          }
          toast.success(`Status: ${EVENT_STATUS_LABELS[res.data.status]}`);
          router.refresh();
        });
      }}
    >
      {EVENT_STATUSES.map((s) => (
        <option key={s} value={s}>
          {EVENT_STATUS_LABELS[s]}
        </option>
      ))}
    </select>
  );
}

export function EventSelectButton({ eventId }: { eventId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const res = await selectEventAction(eventId);
          if (!res.ok) {
            toast.error(res.error);
            return;
          }
          router.refresh();
        })
      }
    >
      Selecionar
    </Button>
  );
}
