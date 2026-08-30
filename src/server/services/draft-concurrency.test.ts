import { beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { DomainError } from "@/lib/errors";
import { createTestEvent, createTestRegistration, resetDb } from "../../../tests/db";
import { addTeam, createDraft, drawPick, drawTeamOrder, startDraft } from "./draft";

const ACTOR = "admin";

async function liveDraft() {
  const event = await createTestEvent();
  for (let i = 0; i < 8; i++) {
    await createTestRegistration(event.id, { nickname: `p${i}`, primaryPosition: "MID", status: "DRAFT_ELIGIBLE" });
  }
  const draft = await createDraft({ eventId: event.id, name: "Conc", mode: "RANDOM" }, ACTOR);
  await addTeam(draft.id, { name: "A" }, ACTOR);
  await addTeam(draft.id, { name: "B" }, ACTOR);
  await drawTeamOrder(draft.id, ACTOR);
  await startDraft(draft.id, ACTOR);
  return draft;
}

beforeEach(resetDb);

describe("drawPick sob concorrência", () => {
  it("5 sorteios simultâneos com requestIds distintos → exatamente 1 PENDING", async () => {
    const draft = await liveDraft();
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => drawPick(draft.id, randomUUID(), ACTOR)),
    );
    const ok = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(4);
    for (const f of failed) expect(f.reason).toBeInstanceOf(DomainError);

    const picks = await prisma.draftPick.findMany({ where: { draftId: draft.id } });
    expect(picks).toHaveLength(1);
    expect(picks[0].status).toBe("PENDING");
    expect(await prisma.draftEvent.count({ where: { draftId: draft.id, type: "PLAYER_DRAWN" } })).toBe(1);
  });

  it("mesmo requestId em paralelo → todos recebem o mesmo pick", async () => {
    const draft = await liveDraft();
    const requestId = randomUUID();
    const results = await Promise.allSettled(Array.from({ length: 4 }, () => drawPick(draft.id, requestId, ACTOR)));
    const ids = new Set<string>();
    for (const r of results) {
      if (r.status === "fulfilled") ids.add(r.value.id);
      else expect(r.reason).toBeInstanceOf(DomainError);
    }
    expect(ids.size).toBe(1);
    expect(await prisma.draftPick.count({ where: { draftId: draft.id } })).toBe(1);
    // Depois da corrida, o mesmo requestId continua idempotente.
    const again = await drawPick(draft.id, requestId, ACTOR);
    expect(ids.has(again.id)).toBe(true);
  });
});
