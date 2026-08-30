"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { actionResult } from "@/lib/errors";
import { eventStatusSchema } from "@/domain/statuses";
import { createEvent, EVENT_COOKIE, updateEventStatus } from "@/server/services/events";

const createEventSchema = z.object({
  name: z.string().trim().min(3, "Nome muito curto."),
  slug: z.string().trim().optional(),
  description: z.string().trim().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

export async function createEventAction(input: z.input<typeof createEventSchema>) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const data = createEventSchema.parse(input);
    const event = await createEvent(
      {
        name: data.name,
        slug: data.slug,
        description: data.description || null,
        startDate: data.startDate ? new Date(data.startDate) : null,
        endDate: data.endDate ? new Date(data.endDate) : null,
      },
      actor,
    );
    const store = await cookies();
    store.set(EVENT_COOKIE, event.id, { path: "/", sameSite: "lax", httpOnly: true });
    revalidatePath("/admin", "layout");
    return event;
  });
}

export async function selectEventAction(eventId: string) {
  return actionResult(async () => {
    await requireAdmin();
    const store = await cookies();
    store.set(EVENT_COOKIE, eventId, { path: "/", sameSite: "lax", httpOnly: true });
    revalidatePath("/admin", "layout");
    return undefined;
  });
}

export async function updateEventStatusAction(eventId: string, status: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const event = await updateEventStatus(eventId, eventStatusSchema.parse(status), actor);
    revalidatePath("/admin", "layout");
    return event;
  });
}
