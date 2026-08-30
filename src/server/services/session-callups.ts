import { prisma } from "@/lib/prisma";
import { DomainError } from "@/lib/errors";
import { INACTIVE_REGISTRATION_STATUSES } from "@/domain/statuses";
import { logAudit } from "./audit";
import { advanceRegistrationStatus } from "./registration-status";

/** Sessões em que ainda faz sentido convocar (não encerradas/canceladas). */
export async function listOpenSessions(eventId: string) {
  return prisma.tryoutSession.findMany({
    where: { eventId, status: { in: ["PLANNED", "CHECK_IN", "RUNNING"] } },
    orderBy: [{ date: "desc" }],
    select: { id: true, name: true, date: true, status: true },
  });
}

/**
 * Convoca inscrições para uma sessão. Ignora quem já está convocado e recusa
 * inscrição fora do processo (cortado/ausente/desistiu) ou de outro evento.
 * Avança REGISTERED/CONFIRMED → TRYOUT_PENDING.
 */
export async function callUpRegistrations(sessionId: string, registrationIds: string[], actor: string) {
  const session = await prisma.tryoutSession.findUnique({
    where: { id: sessionId },
    select: { id: true, eventId: true, status: true },
  });
  if (!session) throw new DomainError("Sessão não encontrada.");
  if (session.status === "FINISHED" || session.status === "CANCELLED") {
    throw new DomainError("Sessão encerrada: não aceita convocação.");
  }

  const regs = await prisma.tryoutRegistration.findMany({
    where: { id: { in: registrationIds } },
    select: { id: true, eventId: true, status: true },
  });
  const skipped: { id: string; reason: string }[] = [];
  const toCall: string[] = [];
  for (const id of registrationIds) {
    const reg = regs.find((r) => r.id === id);
    if (!reg) skipped.push({ id, reason: "Inscrição não encontrada." });
    else if (reg.eventId !== session.eventId) skipped.push({ id, reason: "Inscrição de outro evento." });
    else if ((INACTIVE_REGISTRATION_STATUSES as readonly string[]).includes(reg.status)) {
      skipped.push({ id, reason: "Inscrição fora do processo." });
    } else toCall.push(id);
  }

  const created = await prisma.$transaction(async (tx) => {
    let count = 0;
    for (const registrationId of toCall) {
      const exists = await tx.tryoutSessionPlayer.findUnique({
        where: { sessionId_registrationId: { sessionId, registrationId } },
        select: { id: true },
      });
      if (exists) continue;
      await tx.tryoutSessionPlayer.create({ data: { sessionId, registrationId } });
      await advanceRegistrationStatus(registrationId, "TRYOUT_PENDING", ["REGISTERED", "CONFIRMED"], actor, tx, "Convocado");
      count++;
    }
    if (count > 0) {
      await logAudit(tx, {
        action: "SESSION_CALLUP",
        entity: "TryoutSession",
        entityId: sessionId,
        payload: { registrationIds: toCall, count },
        actor,
      });
    }
    return count;
  });

  return { created, skipped };
}
