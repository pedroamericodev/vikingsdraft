import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ADMIN_ACTOR, isAuthenticated } from "@/server/auth";
import { DomainError } from "@/lib/errors";
import { exportDraft } from "@/integrations/proclubsfc/service";

const formatSchema = z.enum(["csv", "json"]);

function jsonError(status: number, code: string, message: string, extra: Record<string, unknown> = {}) {
  return Response.json({ error: { code, message, ...extra } }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(req: Request, ctx: RouteContext<"/api/admin/drafts/[draftId]/export">) {
  if (!(await isAuthenticated())) return jsonError(401, "UNAUTHORIZED", "Sessão expirada. Faça login novamente.");

  const format = formatSchema.safeParse(new URL(req.url).searchParams.get("format") ?? "csv");
  if (!format.success) return jsonError(400, "BAD_REQUEST", "format deve ser csv ou json.");

  try {
    const { draftId } = await ctx.params;
    const file = await exportDraft(draftId, format.data, ADMIN_ACTOR);
    return new Response(file.content, {
      status: 200,
      headers: {
        "Content-Type": file.contentType,
        "Content-Disposition": `attachment; filename="${file.filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof DomainError) {
      return jsonError(err.code === "NOT_FOUND" ? 404 : 409, err.code, err.message);
    }
    const correlationId = randomUUID();
    console.error(`[api/admin/export] ${correlationId}`, err);
    return jsonError(500, "INTERNAL", "Erro interno", { correlationId });
  }
}
