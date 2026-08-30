"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { actionResult } from "@/lib/errors";
import { attendanceSchema, sessionStatusSchema } from "@/domain/statuses";
import { requireCurrentEvent } from "@/server/services/events";
import { callUpRegistrations } from "@/server/services/session-callups";
import {
  createSession,
  markAbsentFromProcess,
  removeFromSession,
  setAttendance,
  setSessionStatus,
} from "@/server/services/sessions";

function revalidateSession(sessionId: string) {
  revalidatePath("/admin/peneira");
  revalidatePath(`/admin/peneira/sessoes/${sessionId}`);
}

const createSessionSchema = z.object({
  name: z.string().trim().min(2, "Nome muito curto."),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida."),
  startTime: z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida (HH:MM).")
    .or(z.literal(""))
    .optional(),
  notes: z.string().trim().optional(),
});

export async function createSessionAction(input: z.input<typeof createSessionSchema>) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const event = await requireCurrentEvent();
    const data = createSessionSchema.parse(input);
    // Meio-dia UTC evita a data cair no dia anterior em fusos negativos.
    const session = await createSession(
      event.id,
      { name: data.name, date: new Date(`${data.date}T12:00:00Z`), startTime: data.startTime || null, notes: data.notes || null },
      actor,
    );
    revalidatePath("/admin/peneira");
    return session;
  });
}

export async function setSessionStatusAction(sessionId: string, status: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const res = await setSessionStatus(z.string().min(1).parse(sessionId), sessionStatusSchema.parse(status), actor);
    revalidateSession(sessionId);
    return res;
  });
}

export async function callUpAction(sessionId: string, registrationIds: string[]) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const ids = z.array(z.string().min(1)).min(1, "Selecione ao menos um jogador.").parse(registrationIds);
    const res = await callUpRegistrations(z.string().min(1).parse(sessionId), ids, actor);
    revalidateSession(sessionId);
    return res;
  });
}

export async function removeFromSessionAction(sessionId: string, registrationId: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    await removeFromSession(z.string().min(1).parse(sessionId), z.string().min(1).parse(registrationId), actor);
    revalidateSession(sessionId);
    return undefined;
  });
}

export async function setAttendanceAction(sessionId: string, registrationId: string, attendance: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const res = await setAttendance(
      z.string().min(1).parse(sessionId),
      z.string().min(1).parse(registrationId),
      attendanceSchema.parse(attendance),
      actor,
    );
    revalidateSession(sessionId);
    return res;
  });
}

export async function markAbsentFromProcessAction(sessionId: string, registrationId: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    await markAbsentFromProcess(z.string().min(1).parse(sessionId), z.string().min(1).parse(registrationId), actor);
    revalidateSession(sessionId);
    revalidatePath("/admin/jogadores");
    return undefined;
  });
}
