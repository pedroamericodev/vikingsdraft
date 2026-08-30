"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { actionResult } from "@/lib/errors";
import { evaluationInputSchema, evaluationPatchSchema, RANKING_DECISIONS } from "@/domain/evaluation";
import { requireCurrentEvent } from "@/server/services/events";
import { createEvaluation, deleteEvaluation, updateEvaluation } from "@/server/services/evaluations";
import { applyRankingDecision } from "@/server/services/ranking";

function revalidateEvaluationViews(registrationId: string) {
  revalidatePath("/admin/avaliacoes");
  revalidatePath("/admin/classificacao");
  revalidatePath(`/admin/jogadores/${registrationId}`);
}

export async function createEvaluationAction(input: z.input<typeof evaluationInputSchema>) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const data = evaluationInputSchema.parse(input);
    const created = await createEvaluation(data, actor);
    revalidateEvaluationViews(created.registrationId);
    return { id: created.id, registrationId: created.registrationId, sessionId: created.sessionId };
  });
}

const updateSchema = z.object({ id: z.string().min(1), patch: evaluationPatchSchema });

export async function updateEvaluationAction(input: z.input<typeof updateSchema>) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const { id, patch } = updateSchema.parse(input);
    const updated = await updateEvaluation(id, patch, actor);
    revalidateEvaluationViews(updated.registrationId);
    revalidatePath(`/admin/avaliacoes/${id}`);
    return { id: updated.id, registrationId: updated.registrationId };
  });
}

const deleteSchema = z.object({ id: z.string().min(1), reason: z.string().trim().min(3, "Informe o motivo.").max(300) });

export async function deleteEvaluationAction(input: z.input<typeof deleteSchema>) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const { id, reason } = deleteSchema.parse(input);
    const deleted = await deleteEvaluation(id, reason, actor);
    revalidateEvaluationViews(deleted.registrationId);
    revalidatePath(`/admin/avaliacoes/${id}`);
    return { id: deleted.id, registrationId: deleted.registrationId };
  });
}

const decisionSchema = z.object({
  registrationIds: z.array(z.string().min(1)).min(1),
  newStatus: z.enum(RANKING_DECISIONS),
  reason: z.string().trim().max(300).optional(),
});

export async function rankingDecisionAction(input: z.input<typeof decisionSchema>) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const event = await requireCurrentEvent();
    const { registrationIds, newStatus, reason } = decisionSchema.parse(input);
    const result = await applyRankingDecision(event.id, registrationIds, newStatus, reason ?? null, actor);
    revalidatePath("/admin/classificacao");
    revalidatePath("/admin/avaliacoes");
    revalidatePath("/admin/jogadores");
    return result;
  });
}
