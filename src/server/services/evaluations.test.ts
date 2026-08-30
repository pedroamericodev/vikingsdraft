import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createTestEvent, createTestRegistration, resetDb } from "../../../tests/db";
import { summarizeEvaluations } from "@/domain/evaluation";
import {
  createEvaluation,
  deleteEvaluation,
  getEvaluation,
  getEvaluationFormContext,
  listEvaluations,
  listRegistrationEvaluations,
  updateEvaluation,
} from "./evaluations";

const ACTOR = "admin";

async function status(id: string) {
  const r = await prisma.tryoutRegistration.findUniqueOrThrow({ where: { id }, select: { status: true } });
  return r.status;
}

describe("evaluations service", () => {
  beforeEach(resetDb);

  it("múltiplas avaliações do mesmo jogador coexistem e a média é correta", async () => {
    const event = await createTestEvent();
    const reg = await createTestRegistration(event.id, { nickname: "Ragnar", primaryPosition: "CDM", status: "TRYOUT_ACTIVE" });

    await createEvaluation({ registrationId: reg.id, positionPlayed: "CDM", criteria: { passing: 4 }, overall: 7.7 }, ACTOR);
    await createEvaluation({ registrationId: reg.id, positionPlayed: "MID", criteria: { passing: 5 }, overall: 8.4 }, ACTOR);

    const history = await listRegistrationEvaluations(reg.id);
    expect(history).toHaveLength(2);
    expect(history.map((e) => e.overall)).toEqual([7.7, 8.4]);
    expect(summarizeEvaluations(history).average).toBe(8.05);

    const audits = await prisma.auditLog.findMany({ where: { action: "EVALUATION_CREATED" } });
    expect(audits).toHaveLength(2);
  });

  it("status avança para EVALUATED na primeira avaliação e não rebaixa DRAFT_ELIGIBLE", async () => {
    const event = await createTestEvent();
    const active = await createTestRegistration(event.id, { nickname: "Bjorn", primaryPosition: "ST", status: "TRYOUT_ACTIVE" });
    const eligible = await createTestRegistration(event.id, { nickname: "Ivar", primaryPosition: "GK", status: "DRAFT_ELIGIBLE" });

    await createEvaluation({ registrationId: active.id, criteria: { finishing: 3 }, overall: 6 }, ACTOR);
    expect(await status(active.id)).toBe("EVALUATED");

    await createEvaluation({ registrationId: eligible.id, criteria: { reflexes: 5 }, overall: 9 }, ACTOR);
    expect(await status(eligible.id)).toBe("DRAFT_ELIGIBLE");

    const hist = await prisma.registrationStatusHistory.findMany({ where: { registrationId: active.id } });
    expect(hist).toHaveLength(1);
    expect(hist[0]).toMatchObject({ previousStatus: "TRYOUT_ACTIVE", newStatus: "EVALUATED" });
  });

  it("SECOND_EVALUATION + isSecond → EVALUATED; isSecond default vem do status", async () => {
    const event = await createTestEvent();
    const reg = await createTestRegistration(event.id, { nickname: "Floki", primaryPosition: "WING", status: "SECOND_EVALUATION" });

    const created = await createEvaluation({ registrationId: reg.id, criteria: { dribbling: 4 }, overall: 7 }, ACTOR);
    expect(created.isSecond).toBe(true);
    expect(await status(reg.id)).toBe("EVALUATED");

    const hist = await prisma.registrationStatusHistory.findFirst({ where: { registrationId: reg.id } });
    expect(hist?.reason).toBe("2ª avaliação registrada");
  });

  it("SECOND_EVALUATION com isSecond=false não muda status", async () => {
    const event = await createTestEvent();
    const reg = await createTestRegistration(event.id, { nickname: "Lagertha", primaryPosition: "CB", status: "SECOND_EVALUATION" });
    await createEvaluation({ registrationId: reg.id, criteria: { cover: 4 }, overall: 7, isSecond: false }, ACTOR);
    expect(await status(reg.id)).toBe("SECOND_EVALUATION");
  });

  it("soft delete sai da média e da lista, mas o registro permanece", async () => {
    const event = await createTestEvent();
    const reg = await createTestRegistration(event.id, { nickname: "Ubbe", primaryPosition: "MID" });
    const a = await createEvaluation({ registrationId: reg.id, criteria: { vision: 5 }, overall: 9 }, ACTOR);
    await createEvaluation({ registrationId: reg.id, criteria: { vision: 1 }, overall: 3 }, ACTOR);

    await deleteEvaluation(a.id, "Avaliação duplicada", ACTOR);

    const history = await listRegistrationEvaluations(reg.id);
    expect(history).toHaveLength(1);
    expect(summarizeEvaluations(history).average).toBe(3);
    expect(await listEvaluations(event.id)).toHaveLength(1);

    const raw = await prisma.evaluation.findUnique({ where: { id: a.id } });
    expect(raw?.deletedAt).not.toBeNull();
    const audit = await prisma.auditLog.findFirst({ where: { action: "EVALUATION_DELETED", entityId: a.id } });
    expect(JSON.parse(audit?.payload ?? "{}")).toMatchObject({ reason: "Avaliação duplicada" });

    await expect(deleteEvaluation(a.id, "de novo", ACTOR)).rejects.toThrow("já excluída");
    await expect(deleteEvaluation(a.id, "", ACTOR)).rejects.toThrow();
  });

  it("update guarda o payload anterior na auditoria", async () => {
    const event = await createTestEvent();
    const reg = await createTestRegistration(event.id, { nickname: "Hvitserk", primaryPosition: "ST" });
    const e = await createEvaluation({ registrationId: reg.id, criteria: { finishing: 2 }, overall: 5, comment: "fraco" }, ACTOR);

    await updateEvaluation(e.id, { overall: 6.5, criteria: { finishing: 4 }, comment: "melhorou" }, ACTOR);

    const detail = await getEvaluation(e.id);
    expect(detail).toMatchObject({ overall: 6.5, criteria: { finishing: 4 }, comment: "melhorou" });

    const audit = await prisma.auditLog.findFirst({ where: { action: "EVALUATION_UPDATED", entityId: e.id } });
    const payload = JSON.parse(audit?.payload ?? "{}");
    expect(payload.previous).toMatchObject({ overall: 5, criteria: { finishing: 2 }, comment: "fraco" });
    expect(payload.next).toMatchObject({ overall: 6.5 });
  });

  it("valida sessão/partida do evento e deriva sessão da partida", async () => {
    const event = await createTestEvent();
    const other = await createTestEvent("Outra");
    const reg = await createTestRegistration(event.id, { nickname: "Rollo", primaryPosition: "CB" });
    const session = await prisma.tryoutSession.create({ data: { eventId: event.id, name: "Sessão 1", date: new Date() } });
    const match = await prisma.tryoutMatch.create({ data: { sessionId: session.id, name: "Jogo 1" } });
    await prisma.tryoutMatchPlayer.create({ data: { matchId: match.id, registrationId: reg.id, team: "A", position: "CDM" } });
    const foreign = await prisma.tryoutSession.create({ data: { eventId: other.id, name: "Alheia", date: new Date() } });

    await expect(
      createEvaluation({ registrationId: reg.id, sessionId: foreign.id, criteria: { cover: 3 }, overall: 6 }, ACTOR),
    ).rejects.toThrow("não pertence");

    const ctx = await getEvaluationFormContext(event.id, reg.id, { matchId: match.id });
    expect(ctx?.defaultPosition).toBe("CDM");
    expect(ctx?.matchSessionId).toBe(session.id);
    expect(ctx?.sessions[0]?.matches[0]?.id).toBe(match.id);

    const created = await createEvaluation({ registrationId: reg.id, matchId: match.id, criteria: { cover: 3 }, overall: 6 }, ACTOR);
    expect(created.sessionId).toBe(session.id);

    const filtered = await listEvaluations(event.id, { sessionId: session.id, q: "rol" });
    expect(filtered).toHaveLength(1);
    expect(filtered[0].sessionName).toBe("Sessão 1");
    expect(await listEvaluations(event.id, { q: "zzz" })).toHaveLength(0);
  });
});
