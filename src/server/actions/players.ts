"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { actionResult, DomainError } from "@/lib/errors";
import { registrationStatusSchema, type RegistrationStatus } from "@/domain/statuses";
import { playerFormSchema, toRegistrationInput, type PlayerFormInput } from "@/domain/player-input";
import { requireCurrentEvent } from "@/server/services/events";
import { changeRegistrationStatus } from "@/server/services/registration-status";
import { callUpRegistrations } from "@/server/services/session-callups";
import {
  addPlayerNote,
  createRegistration,
  findDuplicatesForEvent,
  updateRegistration,
} from "@/server/services/players";
import { confirmImport, importRowSchema, previewImport } from "@/server/services/import";

const idSchema = z.string().min(1);
const idsSchema = z.array(idSchema).min(1, "Selecione ao menos uma inscrição.").max(500);
const reasonSchema = z.string().trim().max(300).optional();

function revalidatePlayers(registrationId?: string) {
  revalidatePath("/admin/jogadores");
  if (registrationId) revalidatePath(`/admin/jogadores/${registrationId}`);
  revalidatePath("/admin");
}

/* ------------------------------------------------------------------ */
/* Cadastro / edição                                                   */
/* ------------------------------------------------------------------ */

export async function checkDuplicatesAction(
  input: { nickname?: string; discord?: string; eaId?: string },
  excludePlayerId?: string,
) {
  return actionResult(async () => {
    await requireAdmin();
    const event = await requireCurrentEvent();
    return findDuplicatesForEvent(event.id, input, excludePlayerId);
  });
}

export async function createPlayerAction(input: PlayerFormInput, opts: { allowDuplicate?: boolean } = {}) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const event = await requireCurrentEvent();
    const parsed = playerFormSchema.safeParse(input);
    if (!parsed.success) throw new DomainError(parsed.error.issues[0]?.message ?? "Dados inválidos.");
    const created = await createRegistration(event.id, toRegistrationInput(parsed.data), actor, {
      allowDuplicate: !!opts.allowDuplicate,
    });
    revalidatePlayers();
    return created;
  });
}

export async function updatePlayerAction(registrationId: string, input: PlayerFormInput) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const id = idSchema.parse(registrationId);
    const parsed = playerFormSchema.safeParse(input);
    if (!parsed.success) throw new DomainError(parsed.error.issues[0]?.message ?? "Dados inválidos.");
    const updated = await updateRegistration(id, toRegistrationInput(parsed.data), actor);
    revalidatePlayers(id);
    revalidatePath(`/admin/jogadores/${id}/editar`);
    return updated;
  });
}

/* ------------------------------------------------------------------ */
/* Status / convocação                                                 */
/* ------------------------------------------------------------------ */

export async function changeRegistrationStatusAction(registrationId: string, newStatus: string, reason?: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const id = idSchema.parse(registrationId);
    const status = registrationStatusSchema.parse(newStatus);
    const result = await changeRegistrationStatus({ registrationId: id, newStatus: status, reason: reasonSchema.parse(reason) ?? null, actor });
    revalidatePlayers(id);
    return { id: result.id, status: result.status as RegistrationStatus };
  });
}

/** Em lote: cada inscrição é tentada isoladamente; transição inválida vira item em `failed`. */
export async function bulkChangeRegistrationStatusAction(registrationIds: string[], newStatus: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const ids = idsSchema.parse(registrationIds);
    const status = registrationStatusSchema.parse(newStatus);
    const failed: { id: string; error: string }[] = [];
    let changed = 0;
    for (const id of ids) {
      try {
        await changeRegistrationStatus({ registrationId: id, newStatus: status, actor });
        changed++;
      } catch (err) {
        failed.push({ id, error: err instanceof DomainError ? err.message : "Erro inesperado." });
      }
    }
    revalidatePlayers();
    for (const id of ids) revalidatePath(`/admin/jogadores/${id}`);
    return { changed, failed };
  });
}

export async function callUpAction(sessionId: string, registrationIds: string[]) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const result = await callUpRegistrations(idSchema.parse(sessionId), idsSchema.parse(registrationIds), actor);
    revalidatePlayers();
    for (const id of registrationIds) revalidatePath(`/admin/jogadores/${id}`);
    revalidatePath("/admin/peneira");
    return result;
  });
}

/* ------------------------------------------------------------------ */
/* Observações                                                         */
/* ------------------------------------------------------------------ */

export async function addPlayerNoteAction(registrationId: string, text: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const id = idSchema.parse(registrationId);
    const body = z.string().trim().min(1, "Escreva a observação.").max(2000).parse(text);
    const note = await addPlayerNote(id, body, actor);
    revalidatePath(`/admin/jogadores/${id}`);
    return { id: note.id };
  });
}

/* ------------------------------------------------------------------ */
/* Importação                                                          */
/* ------------------------------------------------------------------ */

const MAX_CSV_BYTES = 2 * 1024 * 1024;

export async function previewImportAction(csvText: string) {
  return actionResult(async () => {
    await requireAdmin();
    const event = await requireCurrentEvent();
    if (typeof csvText !== "string" || csvText.length === 0) throw new DomainError("Arquivo vazio.");
    if (csvText.length > MAX_CSV_BYTES) throw new DomainError("Arquivo maior que 2 MB.");
    return previewImport(event.id, csvText);
  });
}

export async function confirmImportAction(rows: unknown[]) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const event = await requireCurrentEvent();
    const parsed = z.array(importRowSchema).max(2000).safeParse(rows);
    if (!parsed.success) throw new DomainError("Linhas inválidas na confirmação. Refaça o preview.");
    const result = await confirmImport(event.id, parsed.data, actor);
    revalidatePlayers();
    return result;
  });
}
