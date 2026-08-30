import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createTestEvent, createTestRegistration, resetDb } from "../../../tests/db";
import { getDashboardStats, getNextSession, getPendencies, getPositionStats } from "./dashboard";

async function seed() {
  const event = await createTestEvent();
  const other = await createTestEvent("Outro Evento");
  await createTestRegistration(other.id, { nickname: "Intruso", primaryPosition: "GK", status: "DRAFT_ELIGIBLE" });

  const gkNever = await createTestRegistration(event.id, { nickname: "GkNever", primaryPosition: "GK", status: "CONFIRMED" });
  const cbOnce = await createTestRegistration(event.id, { nickname: "CbOnce", primaryPosition: "CB", status: "TRYOUT_ACTIVE" });
  const cdmEval = await createTestRegistration(event.id, { nickname: "CdmEval", primaryPosition: "CDM", status: "EVALUATED" });
  const midSecond = await createTestRegistration(event.id, { nickname: "MidSecond", primaryPosition: "MID", status: "SECOND_EVALUATION" });
  const stEligible = await createTestRegistration(event.id, { nickname: "StEligible", primaryPosition: "ST", status: "DRAFT_ELIGIBLE" });
  const stRejected = await createTestRegistration(event.id, { nickname: "StCut", primaryPosition: "ST", status: "REJECTED" });
  const wingDeleted = await createTestRegistration(event.id, { nickname: "WingSoft", primaryPosition: "WING", status: "TRYOUT_ACTIVE" });

  const s1 = await prisma.tryoutSession.create({ data: { eventId: event.id, name: "Sessão 1", date: new Date("2026-01-10"), status: "FINISHED" } });
  const s2 = await prisma.tryoutSession.create({ data: { eventId: event.id, name: "Sessão 2", date: new Date("2026-02-10"), status: "PLANNED" } });
  const s3 = await prisma.tryoutSession.create({ data: { eventId: event.id, name: "Sessão 3", date: new Date("2026-03-10"), status: "CHECK_IN" } });
  await prisma.tryoutSession.create({ data: { eventId: event.id, name: "Cancelada", date: new Date("2026-01-01"), status: "CANCELLED" } });

  await prisma.tryoutSessionPlayer.createMany({
    data: [
      { sessionId: s1.id, registrationId: cbOnce.id, attendance: "PRESENT" },
      { sessionId: s1.id, registrationId: cdmEval.id, attendance: "PRESENT" },
      { sessionId: s1.id, registrationId: midSecond.id, attendance: "PRESENT" },
      { sessionId: s1.id, registrationId: stEligible.id, attendance: "PRESENT" },
      { sessionId: s1.id, registrationId: wingDeleted.id, attendance: "PRESENT" },
      { sessionId: s3.id, registrationId: cbOnce.id, attendance: "PRESENT" },
      { sessionId: s3.id, registrationId: gkNever.id, attendance: "PENDING" },
    ],
  });

  const m1 = await prisma.tryoutMatch.create({ data: { sessionId: s1.id } });
  const m2 = await prisma.tryoutMatch.create({ data: { sessionId: s1.id } });
  await prisma.tryoutMatchPlayer.createMany({
    data: [
      { matchId: m1.id, registrationId: cbOnce.id, team: "A", position: "CB" },
      { matchId: m1.id, registrationId: cdmEval.id, team: "A", position: "CDM" },
      { matchId: m2.id, registrationId: cdmEval.id, team: "B", position: "CDM" },
      { matchId: m1.id, registrationId: stEligible.id, team: "B", position: "ST" },
      { matchId: m2.id, registrationId: stEligible.id, team: "B", position: "ST" },
      { matchId: m1.id, registrationId: wingDeleted.id, team: "B", position: "WING" },
    ],
  });

  await prisma.evaluation.createMany({
    data: [
      { registrationId: cdmEval.id, criteria: "{}", overall: 7 },
      { registrationId: cdmEval.id, criteria: "{}", overall: 8 },
      { registrationId: stEligible.id, criteria: "{}", overall: 9 },
      { registrationId: wingDeleted.id, criteria: "{}", overall: 5, deletedAt: new Date() },
    ],
  });

  return { event, s2, s3, gkNever, cbOnce, cdmEval, midSecond, stEligible, stRejected, wingDeleted };
}

describe("dashboard", () => {
  beforeEach(resetDb);

  it("getDashboardStats agrega por status e conta avaliados sem soft delete", async () => {
    const { event } = await seed();
    const stats = await getDashboardStats(event.id);
    expect(stats.total).toBe(7);
    expect(stats.byStatus.CONFIRMED).toBe(1);
    expect(stats.byStatus.TRYOUT_ACTIVE).toBe(2);
    expect(stats.byStatus.DRAFT_ELIGIBLE).toBe(1);
    expect(stats.byStatus.REJECTED).toBe(1);
    expect(stats.pending).toBe(1);
    expect(stats.inactive).toBe(1);
    expect(stats.evaluated).toBe(2);
  });

  it("getPositionStats devolve as 6 posições na ordem fixa", async () => {
    const { event } = await seed();
    const pos = await getPositionStats(event.id);
    expect(pos.map((p) => p.position)).toEqual(["GK", "CB", "CDM", "MID", "WING", "ST"]);
    const st = pos.find((p) => p.position === "ST")!;
    expect(st).toEqual({ position: "ST", registered: 2, evaluated: 1, pending: 0, eligible: 1 });
    const wing = pos.find((p) => p.position === "WING")!;
    expect(wing).toMatchObject({ registered: 1, evaluated: 0, pending: 1 });
    expect(pos.find((p) => p.position === "GK")).toMatchObject({ registered: 1, pending: 1 });
  });

  it("getNextSession prioriza check-in/andamento sobre planejada", async () => {
    const { event, s3 } = await seed();
    const next = await getNextSession(event.id);
    expect(next?.id).toBe(s3.id);
    expect(next?.calledUp).toBe(2);
    expect(next?.present).toBe(1);

    await prisma.tryoutSession.update({ where: { id: s3.id }, data: { status: "FINISHED" } });
    expect((await getNextSession(event.id))?.name).toBe("Sessão 2");
  });

  it("getPendencies classifica cada pendência", async () => {
    const { event, gkNever, cbOnce, wingDeleted, midSecond, stEligible } = await seed();
    const p = await getPendencies(event.id);
    const ids = (k: keyof typeof p) => p[k].map((i) => i.registrationId).sort();

    expect(ids("neverPlayed")).toEqual([gkNever.id, midSecond.id].sort());
    expect(ids("playedOnce")).toEqual([cbOnce.id, wingDeleted.id].sort());
    expect(ids("noEvaluation")).toEqual([cbOnce.id, wingDeleted.id].sort());
    expect(ids("secondEvaluation")).toEqual([midSecond.id]);
    expect(ids("confirmedNoSession")).toEqual([]);
    expect(ids("eligibleNoDraft")).toEqual([stEligible.id]);
    expect(ids("presentNoTeam")).toEqual([cbOnce.id, midSecond.id].sort());
    expect(p.presentNoTeam.find((i) => i.registrationId === cbOnce.id)?.detail).toBe("Sessão 3");
    expect(p.neverPlayed[0]).toMatchObject({ nickname: expect.any(String), positions: { primaryPosition: expect.any(String) } });
  });

  it("confirmado sem convocação e apto com pick confirmado", async () => {
    const event = await createTestEvent();
    const conf = await createTestRegistration(event.id, { nickname: "Conf", primaryPosition: "GK", status: "CONFIRMED" });
    const apto = await createTestRegistration(event.id, { nickname: "Apto", primaryPosition: "ST", status: "DRAFT_ELIGIBLE" });
    const draft = await prisma.draft.create({ data: { eventId: event.id, name: "Draft" } });
    const team = await prisma.draftTeam.create({ data: { draftId: draft.id, name: "Time" } });
    await prisma.draftPick.create({
      data: { draftId: draft.id, teamId: team.id, registrationId: apto.id, round: 1, pickNumber: 1, status: "CONFIRMED" },
    });
    const p = await getPendencies(event.id);
    expect(p.confirmedNoSession.map((i) => i.registrationId)).toEqual([conf.id]);
    expect(p.eligibleNoDraft).toEqual([]);
  });
});
