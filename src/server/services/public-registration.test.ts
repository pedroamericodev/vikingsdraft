import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createTestEvent, createTestRegistration, resetDb } from "../../../tests/db";
import { publicRegistrationSchema, type PublicRegistrationData } from "@/components/public/registration-schema";
import { createPublicRegistration, createRateLimiter, getPublicEvent } from "./public-registration";

const base = {
  nickname: "Ragnar",
  discord: "Ragnar_Lothbrok",
  eaId: "RAGNAR-EA",
  primaryPosition: "CDM",
  secondaryPosition: "MID",
  tertiaryPosition: "",
  platform: "PS5",
  preferredFoot: "",
  state: "RJ",
  birthDate: "2000-05-10",
  acceptTerms: true,
};

function data(overrides: Record<string, unknown> = {}): PublicRegistrationData {
  return publicRegistrationSchema.parse({ ...base, ...overrides });
}

async function openEvent(name = "Peneira Aberta") {
  const e = await createTestEvent(name);
  return prisma.tryoutEvent.update({ where: { id: e.id }, data: { status: "REGISTRATION_OPEN" } });
}

describe("public registration", () => {
  beforeEach(resetDb);

  it("schema: normaliza selects vazios e valida posições", () => {
    const d = data();
    expect(d.tertiaryPosition).toBeNull();
    expect(d.preferredFoot).toBeNull();
    expect(d.platform).toBe("PS5");
    const dup = publicRegistrationSchema.safeParse({ ...base, secondaryPosition: "CDM" });
    expect(dup.success).toBe(false);
    if (!dup.success) expect(dup.error.issues[0].path).toEqual(["secondaryPosition"]);
    expect(publicRegistrationSchema.safeParse({ ...base, acceptTerms: false }).success).toBe(false);
    expect(publicRegistrationSchema.safeParse({ ...base, primaryPosition: "" }).success).toBe(false);
  });

  it("cria player, inscrição, histórico e auditoria", async () => {
    const event = await openEvent();
    const res = await createPublicRegistration(event.slug, data(), { ip: "1.2.3.4" });
    expect(res.nickname).toBe("Ragnar");
    expect(res.positions).toEqual({ primaryPosition: "CDM", secondaryPosition: "MID", tertiaryPosition: null });

    const reg = await prisma.tryoutRegistration.findUniqueOrThrow({
      where: { id: res.registrationId },
      include: { player: true, statusHistory: true },
    });
    expect(reg.status).toBe("REGISTERED");
    expect(reg.registrationSource).toBe("FORM");
    expect(reg.player.discord).toBe("Ragnar_Lothbrok");
    expect(reg.player.state).toBe("RJ");
    expect(reg.player.birthDate?.toISOString()).toBe("2000-05-10T00:00:00.000Z");
    expect(reg.statusHistory).toHaveLength(1);
    expect(reg.statusHistory[0]).toMatchObject({ previousStatus: null, newStatus: "REGISTERED", actor: "public" });

    const audit = await prisma.auditLog.findMany({ where: { action: "PUBLIC_REGISTRATION" } });
    expect(audit).toHaveLength(1);
    expect(audit[0].entityId).toBe(res.registrationId);
  });

  it("rejeita duplicado por Discord (sem caixa) ou EA ID dentro do evento", async () => {
    const event = await openEvent();
    await createPublicRegistration(event.slug, data());
    await expect(
      createPublicRegistration(event.slug, data({ nickname: "Outro", discord: "ragnar_lothbrok", eaId: "x" })),
    ).rejects.toThrow(/Discord/);
    await expect(
      createPublicRegistration(event.slug, data({ nickname: "Outro", discord: "outro", eaId: "ragnar-ea" })),
    ).rejects.toThrow(/EA ID/);

    // Mesmo Discord em outro evento é permitido.
    const other = await openEvent("Outra Peneira");
    await expect(createPublicRegistration(other.slug, data())).resolves.toBeTruthy();
  });

  it("detecta duplicado contra inscrições importadas pelo admin", async () => {
    const event = await openEvent();
    await createTestRegistration(event.id, { nickname: "Velho", primaryPosition: "GK", discord: "RAGNAR_LOTHBROK" });
    await expect(createPublicRegistration(event.slug, data())).rejects.toThrow(/Discord/);
  });

  it("rejeita evento fechado ou inexistente", async () => {
    const event = await createTestEvent();
    await expect(createPublicRegistration(event.slug, data())).rejects.toThrow(/encerradas/);
    await expect(createPublicRegistration("nao-existe", data())).rejects.toThrow(/encerradas/);
    expect(await getPublicEvent(event.slug)).toMatchObject({ open: false });
    expect(await getPublicEvent("nao-existe")).toBeNull();
  });

  it("rate limiter bloqueia após o máximo na janela", () => {
    const rl = createRateLimiter(3, 1000);
    expect(rl.allow("a", 0)).toBe(true);
    expect(rl.allow("a", 10)).toBe(true);
    expect(rl.allow("a", 20)).toBe(true);
    expect(rl.allow("a", 30)).toBe(false);
    expect(rl.allow("b", 30)).toBe(true);
    expect(rl.allow("a", 1050)).toBe(true);
  });
});
