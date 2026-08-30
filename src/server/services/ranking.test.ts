import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createTestEvent, createTestRegistration, resetDb } from "../../../tests/db";
import { createEvaluation, deleteEvaluation } from "./evaluations";
import { getRanking } from "./ranking";

const ACTOR = "admin";

describe("getRanking", () => {
  beforeEach(resetDb);

  it("ordena por média desc, sem avaliação no fim, e conta partidas", async () => {
    const event = await createTestEvent();
    const a = await createTestRegistration(event.id, { nickname: "Alfa", primaryPosition: "CDM" });
    const b = await createTestRegistration(event.id, { nickname: "Beta", primaryPosition: "CDM" });
    const c = await createTestRegistration(event.id, { nickname: "Charlie", primaryPosition: "ST" });
    const session = await prisma.tryoutSession.create({ data: { eventId: event.id, name: "S1", date: new Date() } });
    const match = await prisma.tryoutMatch.create({ data: { sessionId: session.id } });
    await prisma.tryoutMatchPlayer.create({ data: { matchId: match.id, registrationId: a.id, team: "A", position: "CDM" } });

    await createEvaluation({ registrationId: a.id, positionPlayed: "CDM", criteria: { marking: 3 }, overall: 6 }, ACTOR);
    await createEvaluation({ registrationId: a.id, positionPlayed: "MID", criteria: { vision: 5 }, overall: 9 }, ACTOR);
    await createEvaluation({ registrationId: b.id, positionPlayed: "CDM", criteria: { marking: 4 }, overall: 8 }, ACTOR);

    const rows = await getRanking(event.id);
    expect(rows.map((r) => r.player.nickname)).toEqual(["Beta", "Alfa", "Charlie"]);
    expect(rows[0]).toMatchObject({ rank: 1, average: 8, evaluations: 1 });
    expect(rows[1]).toMatchObject({ rank: 2, average: 7.5, evaluations: 2, matches: 1 });
    expect(rows[2]).toMatchObject({ rank: 3, average: null, evaluations: 0, last: null });
    expect(rows[1].last?.overall).toBe(9);
    expect(c.id).toBe(rows[2].registrationId);
  });

  it("filtra por posição primária e, com byPlayed, por posição jogada", async () => {
    const event = await createTestEvent();
    const a = await createTestRegistration(event.id, { nickname: "Alfa", primaryPosition: "CDM" });
    const b = await createTestRegistration(event.id, { nickname: "Beta", primaryPosition: "ST" });
    await createEvaluation({ registrationId: a.id, positionPlayed: "CDM", criteria: { marking: 3 }, overall: 6 }, ACTOR);
    await createEvaluation({ registrationId: a.id, positionPlayed: "MID", criteria: { vision: 5 }, overall: 9 }, ACTOR);
    await createEvaluation({ registrationId: b.id, positionPlayed: "MID", criteria: { vision: 4 }, overall: 8 }, ACTOR);

    const primary = await getRanking(event.id, { position: "CDM" });
    expect(primary.map((r) => r.player.nickname)).toEqual(["Alfa"]);
    expect(primary[0].average).toBe(7.5);

    const played = await getRanking(event.id, { position: "MID", byPlayed: true });
    expect(played.map((r) => r.player.nickname)).toEqual(["Alfa", "Beta"]);
    expect(played[0]).toMatchObject({ average: 9, evaluations: 1 });
    expect(played[1]).toMatchObject({ average: 8, evaluations: 1 });
  });

  it("avaliação excluída não entra na média", async () => {
    const event = await createTestEvent();
    const a = await createTestRegistration(event.id, { nickname: "Alfa", primaryPosition: "GK" });
    const e = await createEvaluation({ registrationId: a.id, criteria: { reflexes: 1 }, overall: 2 }, ACTOR);
    await createEvaluation({ registrationId: a.id, criteria: { reflexes: 5 }, overall: 9 }, ACTOR);
    await deleteEvaluation(e.id, "erro", ACTOR);

    const rows = await getRanking(event.id);
    expect(rows[0]).toMatchObject({ average: 9, evaluations: 1 });
  });
});
