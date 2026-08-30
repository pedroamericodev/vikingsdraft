import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { DomainError } from "@/lib/errors";
import { parseImportCsv, type ImportRowValues, type ParsedImportRow } from "@/domain/csv";
import { findDuplicateCandidates, normalizeDiscord, normalizeEaId, type DuplicateMatch } from "@/domain/duplicates";
import { positionSetSchema } from "@/domain/positions";
import { platformSchema } from "@/domain/statuses";
import { logAudit } from "./audit";

export type ImportPreviewRow = ParsedImportRow & {
  /** Jogadores já cadastrados que batem (inEvent = já inscrito neste evento). */
  duplicates: (DuplicateMatch & { inEvent: boolean })[];
  /** Match forte com inscrição do evento: será pulada na confirmação. */
  willSkip: boolean;
};

export type ImportPreview = {
  headerErrors: string[];
  unknownColumns: string[];
  total: number;
  valid: number;
  invalid: number;
  /** Válidas que serão puladas por já existirem no evento. */
  existing: number;
  rows: ImportPreviewRow[];
};

async function loadExisting(eventId: string) {
  const players = await prisma.player.findMany({
    select: {
      id: true,
      nickname: true,
      name: true,
      discord: true,
      eaId: true,
      registrations: { where: { eventId }, select: { id: true } },
    },
  });
  return players.map((p) => ({
    playerId: p.id,
    nickname: p.nickname,
    name: p.name,
    discord: p.discord,
    eaId: p.eaId,
    registrationId: p.registrations[0]?.id ?? null,
  }));
}

export async function previewImport(eventId: string, csvText: string): Promise<ImportPreview> {
  const parsed = parseImportCsv(csvText);
  const existing = await loadExisting(eventId);

  const seenDiscord = new Set<string>();
  const seenEaId = new Set<string>();
  const rows: ImportPreviewRow[] = parsed.rows.map((row) => {
    if (!row.values) return { ...row, duplicates: [], willSkip: false };
    const duplicates = findDuplicateCandidates(row.values, existing).map((m) => ({
      ...m,
      inEvent: m.registrationId !== null,
    }));
    const warnings = [...row.warnings];
    let willSkip = duplicates.some((d) => d.strength === "STRONG" && d.inEvent);
    if (willSkip) warnings.push("Já existe inscrição neste evento com o mesmo Discord/EA ID: linha será pulada.");
    for (const d of duplicates) {
      if (d.strength === "STRONG" && !d.inEvent) warnings.push(`Possível duplicado de ${d.nickname} (mesmo ${d.reason === "DISCORD" ? "Discord" : "EA ID"}, outro evento).`);
      if (d.strength === "WEAK") warnings.push(`Nickname parecido com ${d.nickname}${d.inEvent ? " (já inscrito)" : ""}.`);
    }

    const discord = normalizeDiscord(row.values.discord);
    const eaId = normalizeEaId(row.values.eaId);
    if ((discord && seenDiscord.has(discord)) || (eaId && seenEaId.has(eaId))) {
      warnings.push("Discord/EA ID repetido dentro do arquivo: linha será pulada.");
      willSkip = true;
    }
    if (discord) seenDiscord.add(discord);
    if (eaId) seenEaId.add(eaId);

    return { ...row, warnings, duplicates, willSkip };
  });

  const valid = rows.filter((r) => r.values !== null);
  return {
    headerErrors: parsed.headerErrors,
    unknownColumns: parsed.headerMap.unknown,
    total: rows.length,
    valid: valid.length,
    invalid: rows.length - valid.length,
    existing: valid.filter((r) => r.willSkip).length,
    rows,
  };
}

export const importRowSchema = z
  .object({
    line: z.number().int().positive(),
    name: z.string().trim().max(120).nullable(),
    nickname: z.string().trim().min(1).max(60),
    discord: z.string().trim().max(60).nullable(),
    whatsapp: z.string().trim().max(30).nullable(),
    eaId: z.string().trim().max(60).nullable(),
    platform: platformSchema.nullable(),
  })
  .and(positionSetSchema);

export type ImportRowInput = z.infer<typeof importRowSchema>;

export type ImportResult = {
  total: number;
  created: number;
  skipped: { line: number; nickname: string; reason: string }[];
};

/**
 * Importa em transação. Revalida cada linha e reconsulta duplicidade dentro
 * da transação: o preview pode estar velho. Linha já existente no evento
 * (discord/eaId) é pulada, não é erro.
 */
export async function confirmImport(eventId: string, rows: ImportRowInput[], actor: string): Promise<ImportResult> {
  const event = await prisma.tryoutEvent.findUnique({ where: { id: eventId }, select: { id: true } });
  if (!event) throw new DomainError("Evento não encontrado.");
  if (rows.length === 0) throw new DomainError("Nenhuma linha válida para importar.");

  return prisma.$transaction(async (tx) => {
    const regs = await tx.tryoutRegistration.findMany({
      where: { eventId },
      select: { player: { select: { discord: true, eaId: true } } },
    });
    const discords = new Set(regs.map((r) => normalizeDiscord(r.player.discord)).filter((v): v is string => v !== null));
    const eaIds = new Set(regs.map((r) => normalizeEaId(r.player.eaId)).filter((v): v is string => v !== null));

    const skipped: ImportResult["skipped"] = [];
    let created = 0;
    for (const row of rows) {
      const discord = normalizeDiscord(row.discord);
      const eaId = normalizeEaId(row.eaId);
      if ((discord && discords.has(discord)) || (eaId && eaIds.has(eaId))) {
        skipped.push({ line: row.line, nickname: row.nickname, reason: "já existe" });
        continue;
      }
      const values: ImportRowValues = {
        name: row.name,
        nickname: row.nickname,
        discord: row.discord,
        whatsapp: row.whatsapp,
        eaId: row.eaId,
        platform: row.platform,
        primaryPosition: row.primaryPosition,
        secondaryPosition: row.secondaryPosition,
        tertiaryPosition: row.tertiaryPosition,
      };
      await tx.tryoutRegistration.create({
        data: {
          primaryPosition: values.primaryPosition,
          secondaryPosition: values.secondaryPosition,
          tertiaryPosition: values.tertiaryPosition,
          registrationSource: "IMPORT",
          status: "REGISTERED",
          event: { connect: { id: eventId } },
          player: {
            create: {
              name: values.name,
              nickname: values.nickname,
              discord: values.discord,
              whatsapp: values.whatsapp,
              eaId: values.eaId,
              platform: values.platform,
            },
          },
          statusHistory: { create: { previousStatus: null, newStatus: "REGISTERED", reason: "Importação CSV", actor } },
        },
        select: { id: true },
      });
      if (discord) discords.add(discord);
      if (eaId) eaIds.add(eaId);
      created++;
    }

    await logAudit(tx, {
      action: "IMPORT_COMPLETED",
      entity: "TryoutEvent",
      entityId: eventId,
      payload: { total: rows.length, created, skipped: skipped.length },
      actor,
    });
    return { total: rows.length, created, skipped };
  });
}
