import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createHmac, timingSafeEqual } from "node:crypto";
import { DomainError } from "@/lib/errors";

export const SESSION_COOKIE = "vt_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7;

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) throw new Error("AUTH_SECRET ausente ou curto demais.");
  return s;
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("hex");
}

/** Token = "<expiresAtMs>.<hmac>". Sem estado no servidor. */
export function createSessionToken(now = Date.now()): string {
  const exp = String(now + SESSION_TTL_MS);
  return `${exp}.${sign(exp)}`;
}

export function verifySessionToken(token: string | undefined, now = Date.now()): boolean {
  if (!token) return false;
  const [exp, mac] = token.split(".");
  if (!exp || !mac) return false;
  if (Number(exp) < now) return false;
  const expected = sign(exp);
  if (expected.length !== mac.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(mac));
}

export function checkAdminPassword(password: string): boolean {
  const expected = process.env.ADMIN_PASSWORD ?? "";
  if (!expected) return false;
  const a = Buffer.from(password);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function isAuthenticated(): Promise<boolean> {
  const store = await cookies();
  return verifySessionToken(store.get(SESSION_COOKIE)?.value);
}

/** Identificação do operador para histórico/auditoria. Sem multiusuário: "admin". */
export const ADMIN_ACTOR = "admin";

/**
 * Chamar no início de toda server action e route handler interno. Server
 * functions são alcançáveis por POST direto, o proxy não basta.
 */
export async function requireAdmin(): Promise<string> {
  if (!(await isAuthenticated())) throw new DomainError("Sessão expirada. Faça login novamente.", "UNAUTHORIZED");
  return ADMIN_ACTOR;
}

/** Versão para páginas: redireciona em vez de lançar. */
export async function requireAdminPage(): Promise<void> {
  if (!(await isAuthenticated())) redirect("/login");
}

/** Bearer token da API pública de integração (/api/v1). */
export function verifyIntegrationToken(authorization: string | null): boolean {
  const expected = process.env.INTEGRATION_API_TOKEN;
  if (!expected) return false;
  const m = authorization?.match(/^Bearer\s+(.+)$/i);
  if (!m) return false;
  const a = Buffer.from(m[1]);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
