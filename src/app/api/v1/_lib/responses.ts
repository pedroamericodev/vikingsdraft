import { randomUUID } from "node:crypto";
import { PROCLUBSFC_API_VERSION } from "@/integrations/proclubsfc/types";

const BASE_HEADERS = {
  "Cache-Control": "no-store",
  "X-API-Version": PROCLUBSFC_API_VERSION,
} as const;

export function apiJson(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: BASE_HEADERS });
}

export function apiError(status: number, code: string, message: string, extra: Record<string, unknown> = {}): Response {
  return apiJson({ error: { code, message, ...extra } }, status);
}

export function unauthorized(): Response {
  return apiError(401, "UNAUTHORIZED", "Token ausente ou inválido. Use Authorization: Bearer <token>.");
}

export function notFound(message = "Recurso não encontrado."): Response {
  return apiError(404, "NOT_FOUND", message);
}

/** Loga o erro completo no servidor; o cliente recebe só o correlationId. */
export function internalError(err: unknown): Response {
  const correlationId = randomUUID();
  console.error(`[api/v1] ${correlationId}`, err);
  return apiError(500, "INTERNAL", "Erro interno", { correlationId });
}
