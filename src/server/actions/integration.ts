"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { actionResult } from "@/lib/errors";
import { publishDraftResult } from "@/integrations/proclubsfc/service";

export async function publishDraftResultAction(draftId: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const id = z.string().trim().min(1, "Draft inválido.").parse(draftId);
    const record = await publishDraftResult(id, actor);
    revalidatePath("/admin/integracoes");
    return { exportId: record.id, createdAt: record.createdAt.toISOString() };
  });
}
