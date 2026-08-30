import "server-only";
import type { IntegrationExport, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DomainError } from "@/lib/errors";
import { slugify } from "@/domain/format";
import { logAudit } from "@/server/services/audit";
import { draftResultToCsv, draftResultToProClubsFC } from "./mapper";
import type { ProClubsFCDraftResultV1, ProClubsFCExportFormat } from "./types";

export const PROCLUBSFC_TARGET = "proclubsfc";
export const DOWNLOAD_TARGET = "download";

/**
 * Select restrito de propósito: o que não é selecionado aqui não chega ao
 * mapper, então contato/notas/avaliações não têm como vazar para o payload.
 */
const draftResultInclude = {
  event: { select: { publicId: true, name: true, slug: true } },
  teams: {
    orderBy: [{ draftOrder: "asc" }, { createdAt: "asc" }],
    select: {
      publicId: true,
      name: true,
      shortName: true,
      captain: true,
      draftOrder: true,
      createdAt: true,
      picks: {
        where: { status: "CONFIRMED" },
        orderBy: { pickNumber: "asc" },
        select: {
          pickNumber: true,
          registration: {
            select: {
              primaryPosition: true,
              secondaryPosition: true,
              tertiaryPosition: true,
              player: { select: { publicId: true, name: true, nickname: true, eaId: true, platform: true } },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.DraftInclude;

/** Draft FINISHED mais recente do evento (por publicId), já no formato v1. null → 404. */
export async function getProClubsFCDraftResult(eventPublicId: string): Promise<ProClubsFCDraftResultV1 | null> {
  const draft = await prisma.draft.findFirst({
    where: { status: "FINISHED", event: { publicId: eventPublicId } },
    orderBy: [{ finishedAt: "desc" }, { createdAt: "desc" }],
    include: draftResultInclude,
  });
  return draft ? draftResultToProClubsFC(draft) : null;
}

async function loadFinishedDraft(draftId: string) {
  const draft = await prisma.draft.findUnique({ where: { id: draftId }, include: draftResultInclude });
  if (!draft) throw new DomainError("Draft não encontrado.", "NOT_FOUND");
  if (draft.status !== "FINISHED") {
    throw new DomainError("Só drafts finalizados podem ser exportados.", "DRAFT_NOT_FINISHED");
  }
  return draft;
}

function countPlayers(payload: ProClubsFCDraftResultV1): number {
  return payload.teams.reduce((n, t) => n + t.players.length, 0);
}

/** Snapshot do resultado para o ProClubsFC: registro + auditoria. */
export async function publishDraftResult(draftId: string, actor: string): Promise<IntegrationExport> {
  const draft = await loadFinishedDraft(draftId);
  const payload = draftResultToProClubsFC(draft);
  return prisma.$transaction(async (tx) => {
    const record = await tx.integrationExport.create({
      data: {
        eventId: draft.eventId,
        draftId: draft.id,
        format: "json",
        target: PROCLUBSFC_TARGET,
        payload: JSON.stringify(payload),
        actor,
      },
    });
    await logAudit(tx, {
      action: "INTEGRATION_PUBLISHED",
      entity: "Draft",
      entityId: draft.id,
      payload: { exportId: record.id, target: PROCLUBSFC_TARGET, teams: payload.teams.length, players: countPlayers(payload) },
      actor,
    });
    return record;
  });
}

export type DraftExportFile = {
  record: IntegrationExport;
  filename: string;
  contentType: string;
  content: string;
};

/** Arquivo para download do operador (mesmo conteúdo do payload público). */
export async function exportDraft(draftId: string, format: ProClubsFCExportFormat, actor: string): Promise<DraftExportFile> {
  const draft = await loadFinishedDraft(draftId);
  const payload = draftResultToProClubsFC(draft);
  const content = format === "csv" ? draftResultToCsv(payload) : JSON.stringify(payload, null, 2);
  const filename = `draft-${draft.event.slug}-${slugify(draft.name) || "resultado"}.${format}`;
  const contentType = format === "csv" ? "text/csv; charset=utf-8" : "application/json; charset=utf-8";

  const record = await prisma.$transaction(async (tx) => {
    const created = await tx.integrationExport.create({
      data: { eventId: draft.eventId, draftId: draft.id, format, target: DOWNLOAD_TARGET, payload: content, actor },
    });
    await logAudit(tx, {
      action: "EXPORT_CREATED",
      entity: "Draft",
      entityId: draft.id,
      payload: { exportId: created.id, format, filename, players: countPlayers(payload) },
      actor,
    });
    return created;
  });

  return { record, filename, contentType, content };
}

export async function listExports(eventId: string, take = 50) {
  return prisma.integrationExport.findMany({
    where: { eventId },
    orderBy: { createdAt: "desc" },
    take,
    include: { draft: { select: { id: true, publicId: true, name: true } } },
  });
}

export async function listFinishedDrafts(eventId: string) {
  return prisma.draft.findMany({
    where: { eventId, status: "FINISHED" },
    orderBy: [{ finishedAt: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      publicId: true,
      name: true,
      finishedAt: true,
      _count: { select: { teams: true, picks: { where: { status: "CONFIRMED" } } } },
    },
  });
}

export type IntegrationTokenStatus = "missing" | "weak" | "ok";

/** Só o estado, nunca o valor: a página mostra "configurado/não configurado". */
export function integrationTokenStatus(): IntegrationTokenStatus {
  const token = process.env.INTEGRATION_API_TOKEN ?? "";
  if (!token) return "missing";
  if (token === "changeme" || token.length < 16) return "weak";
  return "ok";
}
