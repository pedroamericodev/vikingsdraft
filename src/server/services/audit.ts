import type { Db } from "@/lib/prisma";

export type AuditInput = {
  action: string;
  entity: string;
  entityId?: string | null;
  payload?: unknown;
  actor?: string | null;
};

/** Passar o `tx` quando a ação crítica estiver dentro de uma transação. */
export async function logAudit(db: Db, input: AuditInput): Promise<void> {
  await db.auditLog.create({
    data: {
      action: input.action,
      entity: input.entity,
      entityId: input.entityId ?? null,
      payload: input.payload === undefined ? null : JSON.stringify(input.payload),
      actor: input.actor ?? null,
    },
  });
}
