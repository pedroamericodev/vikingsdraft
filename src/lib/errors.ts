import { ZodError } from "zod";

/**
 * Erro de regra de negócio: mensagem segura para mostrar ao operador.
 * Qualquer outro erro vira mensagem genérica na UI (ver actionResult).
 */
export class DomainError extends Error {
  readonly code: string;
  constructor(message: string, code = "DOMAIN_ERROR") {
    super(message);
    this.name = "DomainError";
    this.code = code;
  }
}

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

/** Envelopa uma server action: DomainError vira erro legível, o resto é genérico. */
export async function actionResult<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (err) {
    if (err instanceof DomainError) return { ok: false, error: err.message };
    if (err instanceof ZodError) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of err.issues) {
        const key = issue.path.join(".") || "_";
        (fieldErrors[key] ??= []).push(issue.message);
      }
      const first = err.issues[0];
      const where = first?.path.length ? ` (${first.path.join(".")})` : "";
      return { ok: false, error: `Dados inválidos${where}: ${first?.message ?? "verifique os campos."}`, fieldErrors };
    }
    if (isRedirectError(err)) throw err;
    console.error(err);
    return { ok: false, error: "Erro inesperado. Tente novamente." };
  }
}

function isRedirectError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "digest" in err &&
    typeof (err as { digest: unknown }).digest === "string" &&
    (err as { digest: string }).digest.startsWith("NEXT_")
  );
}
