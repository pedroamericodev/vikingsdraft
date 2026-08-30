"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { selectEventAction } from "@/server/actions/events";
import type { EventSummary } from "@/server/services/events";
import { EVENT_STATUS_LABELS } from "@/domain/statuses";

export function EventSwitcher({ events, currentId }: { events: EventSummary[]; currentId: string | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  if (events.length === 0) return null;

  return (
    <label className="flex items-center gap-2">
      <span className="vl-eyebrow hidden sm:inline">Evento</span>
      <select
        className="h-8 max-w-[220px] border border-line-strong bg-bg px-2 text-xs font-semibold tracking-wide text-text uppercase outline-none focus-visible:border-brand disabled:opacity-60"
        value={currentId ?? ""}
        disabled={pending}
        onChange={(e) => {
          const id = e.target.value;
          startTransition(async () => {
            const res = await selectEventAction(id);
            if (!res.ok) toast.error(res.error);
            else router.refresh();
          });
        }}
      >
        {events.map((e) => (
          <option key={e.id} value={e.id}>
            {e.name} · {EVENT_STATUS_LABELS[e.status]}
          </option>
        ))}
      </select>
    </label>
  );
}
