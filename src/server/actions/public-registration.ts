"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { DomainError, actionResult } from "@/lib/errors";
import { publicRegistrationSchema } from "@/components/public/registration-schema";
import { createPublicRegistration, createRateLimiter } from "@/server/services/public-registration";

// Sem requireAdmin: rota pública. A proteção é rate limit + validação forte.
const limiter = createRateLimiter(10, 10 * 60 * 1000);

async function clientIp(): Promise<string> {
  const h = await headers();
  const fwd = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || h.get("x-real-ip") || "unknown";
}

export async function publicRegisterAction(slug: string, input: unknown) {
  return actionResult(async () => {
    const ip = await clientIp();
    if (!limiter.allow(ip)) throw new DomainError("Muitas tentativas. Aguarde alguns minutos e tente de novo.");
    const parsed = publicRegistrationSchema.safeParse(input);
    if (!parsed.success) throw new DomainError("Dados inválidos. Revise os campos destacados.");
    const result = await createPublicRegistration(String(slug), parsed.data, { ip });
    revalidatePath("/admin", "layout");
    return result;
  });
}
