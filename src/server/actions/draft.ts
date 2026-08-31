"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { actionResult, DomainError } from "@/lib/errors";
import { draftModeSchema, invalidationReasonSchema } from "@/domain/statuses";
import { compositionSchema } from "@/domain/draft";
import { requireCurrentEvent } from "@/server/services/events";
import {
  addTeam,
  autoDrawTeams,
  confirmPick,
  createDraft,
  deleteDraft,
  drawPick,
  drawTeamOrder,
  finishDraft,
  invalidatePick,
  pauseDraft,
  removeConfirmedPick,
  removeTeam,
  resumeDraft,
  startDraft,
  updateDraftSettings,
  updateTeam,
} from "@/server/services/draft";

const targetSchema = z.number().int().min(1).max(50).nullable();

const createDraftSchema = z.object({
  name: z.string().trim().min(2, "Nome muito curto."),
  mode: draftModeSchema,
  targetPerTeam: targetSchema.optional(),
});

const settingsSchema = z.object({
  name: z.string().trim().min(2, "Nome muito curto.").optional(),
  mode: draftModeSchema.optional(),
  targetPerTeam: targetSchema.optional(),
  composition: compositionSchema.nullable().optional(),
});

const teamSchema = z.object({
  name: z.string().trim().min(1, "Nome do time é obrigatório."),
  shortName: z.string().trim().max(6).optional().nullable(),
  captain: z.string().trim().optional().nullable(),
});

const autoDrawSchema = z.object({ teamCount: z.number().int().min(2).max(12) });

const invalidateSchema = z.object({
  reason: invalidationReasonSchema,
  note: z.string().trim().max(500).optional().nullable(),
  removeFromPool: z.boolean().optional(),
});

const removeSchema = z.object({
  reason: invalidationReasonSchema,
  note: z.string().trim().max(500).optional().nullable(),
});

function revalidateDraft(draftId: string) {
  revalidatePath("/admin/draft");
  revalidatePath(`/admin/draft/${draftId}`);
  revalidatePath(`/admin/draft/${draftId}/resultado`);
}

export async function createDraftAction(input: z.input<typeof createDraftSchema>) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const data = createDraftSchema.parse(input);
    const event = await requireCurrentEvent();
    const draft = await createDraft(
      { eventId: event.id, name: data.name, mode: data.mode, targetPerTeam: data.targetPerTeam ?? null },
      actor,
    );
    revalidatePath("/admin/draft");
    return { id: draft.id };
  });
}

export async function deleteDraftAction(draftId: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    await deleteDraft(draftId, actor);
    revalidatePath("/admin/draft");
    return undefined;
  });
}

export async function updateDraftSettingsAction(draftId: string, input: z.input<typeof settingsSchema>) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const data = settingsSchema.parse(input);
    await updateDraftSettings(draftId, data, actor);
    revalidateDraft(draftId);
    return undefined;
  });
}

export async function addTeamAction(draftId: string, input: z.input<typeof teamSchema>) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const team = await addTeam(draftId, teamSchema.parse(input), actor);
    revalidateDraft(draftId);
    return { id: team.id };
  });
}

export async function autoDrawTeamsAction(draftId: string, input: z.input<typeof autoDrawSchema>) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const result = await autoDrawTeams(draftId, autoDrawSchema.parse(input).teamCount, actor);
    revalidateDraft(draftId);
    return result;
  });
}

export async function updateTeamAction(draftId: string, teamId: string, input: z.input<typeof teamSchema>) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    await updateTeam(teamId, teamSchema.parse(input), actor);
    revalidateDraft(draftId);
    return undefined;
  });
}

export async function removeTeamAction(teamId: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const draftId = await removeTeam(teamId, actor);
    revalidateDraft(draftId);
    return undefined;
  });
}

export async function drawOrderAction(draftId: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const res = await drawTeamOrder(draftId, actor);
    revalidateDraft(draftId);
    return res;
  });
}

export async function startDraftAction(draftId: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    await startDraft(draftId, actor);
    revalidateDraft(draftId);
    return undefined;
  });
}

export async function pauseDraftAction(draftId: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    await pauseDraft(draftId, actor);
    revalidateDraft(draftId);
    return undefined;
  });
}

export async function resumeDraftAction(draftId: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    await resumeDraft(draftId, actor);
    revalidateDraft(draftId);
    return undefined;
  });
}

export async function finishDraftAction(draftId: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    await finishDraft(draftId, actor);
    revalidateDraft(draftId);
    return undefined;
  });
}

/** requestId é gerado no cliente ao renderizar o botão: duplo clique = mesmo pick. */
export async function drawPickAction(draftId: string, requestId: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const id = z.string().uuid().safeParse(requestId);
    if (!id.success) throw new DomainError("requestId inválido.");
    const pick = await drawPick(draftId, id.data, actor);
    revalidateDraft(draftId);
    return { pickId: pick.id, registrationId: pick.registrationId };
  });
}

export async function confirmPickAction(pickId: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const res = await confirmPick(pickId, actor);
    revalidateDraft(res.draftId);
    return res;
  });
}

export async function invalidatePickAction(pickId: string, input: z.input<typeof invalidateSchema>) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const res = await invalidatePick(pickId, invalidateSchema.parse(input), actor);
    revalidateDraft(res.draftId);
    return res;
  });
}

export async function removeConfirmedPickAction(pickId: string, input: z.input<typeof removeSchema>) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const res = await removeConfirmedPick(pickId, removeSchema.parse(input), actor);
    revalidateDraft(res.draftId);
    return res;
  });
}
