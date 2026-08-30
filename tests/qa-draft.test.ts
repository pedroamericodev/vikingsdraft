import { beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { createTestEvent, createTestRegistration, resetDb } from "./db";
import {
  addTeam,
  confirmPick,
  createDraft,
  drawPick,
  drawTeamOrder,
  getDraftBoard,
  invalidatePick,
  removeConfirmedPick,
  startDraft,
} from "@/server/services/draft";
import { createSession, markAbsentFromProcess } from "@/server/services/sessions";
import { callUpRegistrations } from "@/server/services/session-callups";
import { changeRegistrationStatus } from "@/server/services/registration-status";

const ACTOR = "admin";

async function liveDraft(target: number | null, players = 6) {
  const event = await createTestEvent();
  for (let i = 0; i < players; i++) {
    await createTestRegistration(event.id, { nickname: `p${i}`, primaryPosition: "MID", status: "DRAFT_ELIGIBLE" });
  }
  const draft = await createDraft({ eventId: event.id, name: "QA", mode: "RANDOM", targetPerTeam: target }, ACTOR);
  await addTeam(draft.id, { name: "A" }, ACTOR);
  await addTeam(draft.id, { name: "B" }, ACTOR);
  await drawTeamOrder(draft.id, ACTOR);
  await startDraft(draft.id, ACTOR);
  return { event, draft };
}

beforeEach(resetDb);

describe("draft: regressões do QA", () => {
  it("invalidar com AUSENTE + remover do processo tira o jogador do pool", async () => {
    const { draft } = await liveDraft(null);
    const pick = await drawPick(draft.id, randomUUID(), ACTOR);
    const res = await invalidatePick(pick.id, { reason: "AUSENTE", removeFromPool: true }, ACTOR);
    expect(res.registrationStatus).toBe("ABSENT");
    const stored = await prisma.draftPick.findUniqueOrThrow({ where: { id: pick.id } });
    expect(stored.status).toBe("INVALIDATED");
    expect(stored.activeKey).toBeNull();
    const board = await getDraftBoard(draft.id);
    expect(board!.pool.total).toBe(5);
  });

  it("time cheio é pulado: após remoção em outro time, o sorteio vai para quem tem vaga", async () => {
    const { draft } = await liveDraft(1, 4);
    const board0 = await getDraftBoard(draft.id);
    const [teamA, teamB] = board0!.teams;
    const p1 = await drawPick(draft.id, randomUUID(), ACTOR);
    await confirmPick(p1.id, ACTOR);
    const p2 = await drawPick(draft.id, randomUUID(), ACTOR);
    await confirmPick(p2.id, ACTOR);
    expect(p1.teamId).toBe(teamA.id);
    expect(p2.teamId).toBe(teamB.id);

    await expect(drawPick(draft.id, randomUUID(), ACTOR)).rejects.toThrow(/Todos os times atingiram/);

    await removeConfirmedPick(p1.id, { reason: "DESISTIU" }, ACTOR);
    const p3 = await drawPick(draft.id, randomUUID(), ACTOR);
    expect(p3.teamId).toBe(teamA.id);
    const board = await getDraftBoard(draft.id);
    expect(board!.currentTeam!.id).toBe(teamA.id);
  });

  it("confirmação dupla do mesmo pick não passa duas vezes", async () => {
    const { draft } = await liveDraft(null);
    const pick = await drawPick(draft.id, randomUUID(), ACTOR);
    const results = await Promise.allSettled([confirmPick(pick.id, ACTOR), confirmPick(pick.id, ACTOR)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const events = await prisma.draftEvent.count({ where: { draftId: draft.id, type: "PLAYER_ASSIGNED" } });
    expect(events).toBe(1);
  });
});

describe("transições: ausente em qualquer etapa ativa", () => {
  it("marcar ausente do processo funciona para inscrição já avaliada", async () => {
    const event = await createTestEvent();
    const reg = await createTestRegistration(event.id, { nickname: "x", primaryPosition: "GK", status: "CONFIRMED" });
    const session = await createSession(event.id, { name: "S1", date: new Date() }, ACTOR);
    await callUpRegistrations(session.id, [reg.id], ACTOR);
    await changeRegistrationStatus({ registrationId: reg.id, newStatus: "EVALUATED", actor: ACTOR });
    await markAbsentFromProcess(session.id, reg.id, ACTOR);
    const stored = await prisma.tryoutRegistration.findUniqueOrThrow({ where: { id: reg.id } });
    expect(stored.status).toBe("ABSENT");
  });
});
