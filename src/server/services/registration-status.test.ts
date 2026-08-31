import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createTestEvent, createTestRegistration, resetDb } from "../../../tests/db";
import { changeRegistrationStatus } from "./registration-status";

beforeEach(resetDb);

describe("status legado do Draft", () => {
  it("não permite aplicar DRAFT_ELIGIBLE a uma inscrição ativa", async () => {
    const event = await createTestEvent();
    const registration = await createTestRegistration(event.id, {
      nickname: "Freya",
      primaryPosition: "MID",
      status: "EVALUATED",
    });

    await expect(
      changeRegistrationStatus({ registrationId: registration.id, newStatus: "DRAFT_ELIGIBLE", actor: "admin" }),
    ).rejects.toMatchObject({ code: "LEGACY_STATUS" });

    const stored = await prisma.tryoutRegistration.findUniqueOrThrow({ where: { id: registration.id } });
    expect(stored.status).toBe("EVALUATED");
  });

  it("permite normalizar uma inscrição histórica sem perder o registro", async () => {
    const event = await createTestEvent();
    const registration = await createTestRegistration(event.id, {
      nickname: "Ragnar",
      primaryPosition: "GK",
      status: "DRAFT_ELIGIBLE",
    });

    await changeRegistrationStatus({ registrationId: registration.id, newStatus: "EVALUATED", actor: "admin" });

    const history = await prisma.registrationStatusHistory.findMany({
      where: { registrationId: registration.id },
      orderBy: { createdAt: "asc" },
    });
    expect(history.map((entry) => [entry.previousStatus, entry.newStatus])).toEqual([
      [null, "DRAFT_ELIGIBLE"],
      ["DRAFT_ELIGIBLE", "EVALUATED"],
    ]);
  });
});
