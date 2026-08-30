import { prisma } from "@/lib/prisma";

export type AuditLogEntry = {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  payload: string | null;
  actor: string | null;
  createdAt: Date;
};

export async function listAuditLog(opts: { action?: string | null; limit?: number } = {}): Promise<AuditLogEntry[]> {
  const limit = Math.min(Math.max(opts.limit ?? 100, 1), 500);
  return prisma.auditLog.findMany({
    where: opts.action ? { action: opts.action } : undefined,
    orderBy: [{ createdAt: "desc" }],
    take: limit,
  });
}

/** Ações distintas já registradas, para o filtro. */
export async function listAuditActions(): Promise<string[]> {
  const rows = await prisma.auditLog.findMany({ distinct: ["action"], select: { action: true }, orderBy: { action: "asc" } });
  return rows.map((r) => r.action);
}
