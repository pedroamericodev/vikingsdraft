import { prisma, type Db } from "@/lib/prisma";
import { DomainError } from "@/lib/errors";
import {
  canTransition,
  isLegacyRegistrationStatus,
  REGISTRATION_STATUS_LABELS,
  registrationStatusSchema,
  type RegistrationStatus,
} from "@/domain/statuses";
import { logAudit } from "./audit";

export type ChangeStatusInput = {
  registrationId: string;
  newStatus: RegistrationStatus;
  reason?: string | null;
  actor: string;
  /** Pula a matriz de transições (uso interno: correções administrativas). */
  force?: boolean;
};

/**
 * Único caminho para mudar status de inscrição. Grava histórico e auditoria
 * na mesma transação. Se `db` for um tx, participa dele.
 */
export async function changeRegistrationStatus(input: ChangeStatusInput, db: Db = prisma) {
  const run = async (tx: Db) => {
    const reg = await tx.tryoutRegistration.findUnique({
      where: { id: input.registrationId },
      select: { id: true, status: true },
    });
    if (!reg) throw new DomainError("Inscrição não encontrada.");

    const from = registrationStatusSchema.parse(reg.status);
    const to = input.newStatus;
    if (from === to) return reg;
    if (isLegacyRegistrationStatus(to)) {
      throw new DomainError("\"Apto ao Draft\" é um status legado e não pode mais ser aplicado.", "LEGACY_STATUS");
    }
    if (!input.force && !canTransition(from, to)) {
      throw new DomainError(
        `Transição inválida: ${REGISTRATION_STATUS_LABELS[from]} → ${REGISTRATION_STATUS_LABELS[to]}.`,
        "INVALID_TRANSITION",
      );
    }

    const updated = await tx.tryoutRegistration.update({
      where: { id: reg.id },
      data: { status: to },
      select: { id: true, status: true, eventId: true, playerId: true },
    });
    await tx.registrationStatusHistory.create({
      data: {
        registrationId: reg.id,
        previousStatus: from,
        newStatus: to,
        reason: input.reason ?? null,
        actor: input.actor,
      },
    });
    await logAudit(tx, {
      action: "REGISTRATION_STATUS_CHANGED",
      entity: "TryoutRegistration",
      entityId: reg.id,
      payload: { from, to, reason: input.reason ?? null },
      actor: input.actor,
    });
    return updated;
  };

  // Um PrismaClient tem $transaction; um tx interativo não.
  if ("$transaction" in db) return db.$transaction((tx) => run(tx));
  return run(db);
}

/**
 * Avança o status apenas se ele ainda estiver "atrás" no fluxo. Usado por
 * eventos automáticos (check-in, primeira avaliação) que não devem rebaixar um
 * status decidido manualmente ou preservado por histórico.
 */
export async function advanceRegistrationStatus(
  registrationId: string,
  to: RegistrationStatus,
  onlyFrom: readonly RegistrationStatus[],
  actor: string,
  db: Db = prisma,
  reason?: string,
) {
  const reg = await db.tryoutRegistration.findUnique({
    where: { id: registrationId },
    select: { status: true },
  });
  if (!reg) throw new DomainError("Inscrição não encontrada.");
  const from = registrationStatusSchema.parse(reg.status);
  if (!onlyFrom.includes(from)) return null;
  return changeRegistrationStatus({ registrationId, newStatus: to, actor, reason }, db);
}
