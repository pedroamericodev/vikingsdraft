import { DomainError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";

/** Sessões em que ainda faz sentido convocar (não encerradas/canceladas). */
export async function listOpenSessions(eventId: string) {
  return prisma.tryoutSession.findMany({
    where: { eventId, status: { in: ["PLANNED", "CHECK_IN", "RUNNING"] } },
    orderBy: [{ date: "desc" }],
    select: { id: true, name: true, date: true, status: true },
  });
}

/**
 * Compatibilidade temporária para os chamadores da convocação legada.
 * A sessão já nasce com todos os participantes ativos do evento, portanto
 * nenhuma convocação manual é aceita.
 */
export async function callUpRegistrations(sessionId: string, registrationIds: string[], actor: string) {
  void sessionId;
  void registrationIds;
  void actor;
  throw new DomainError("Convocação manual foi removida. Crie uma sessão para incluir automaticamente os jogadores ativos.");
}
