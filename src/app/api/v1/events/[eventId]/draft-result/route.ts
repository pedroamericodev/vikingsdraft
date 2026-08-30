import { verifyIntegrationToken } from "@/server/auth";
import { getProClubsFCDraftResult } from "@/integrations/proclubsfc/service";
import { apiJson, internalError, notFound, unauthorized } from "../../../_lib/responses";

export async function GET(req: Request, ctx: RouteContext<"/api/v1/events/[eventId]/draft-result">) {
  if (!verifyIntegrationToken(req.headers.get("authorization"))) return unauthorized();
  try {
    const { eventId } = await ctx.params;
    const payload = await getProClubsFCDraftResult(eventId);
    if (!payload) return notFound("Evento não encontrado ou sem draft finalizado.");
    return apiJson(payload);
  } catch (err) {
    return internalError(err);
  }
}
