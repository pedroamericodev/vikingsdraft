import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createTestEvent, createTestRegistration, resetDb } from "../../../tests/db";
import { callUpRegistrations } from "./session-callups";
import {
  createSession,
  getSessionPlayers,
  getSessionSummary,
  listCallableRegistrations,
  listSessionsWithCounts,
  markAbsentFromProcess,
  removeFromSession,
  setAttendance,
  setSessionStatus,
} from "./sessions";
import { assignMatchPlayer, createMatch } from "./matches";

const actor = "test";

describe("sessions", () => {
  beforeEach(resetDb);

  it("cria sessão e lista com contadores", async () => {
    const event = await createTestEvent();
    const s = await createSession(event.id, { name: "Sessão 1", date: new Date("2026-09-01"), startTime: "20:00" }, actor);
    const a = await createTestRegistration(event.id, { nickname: "A", primaryPosition: "GK" });
    const b = await createTestRegistration(event.id, { nickname: "B", primaryPosition: "ST" });
    const c = await createTestRegistration(event.id, { nickname: "C", primaryPosition: "CB" });
    await callUpRegistrations(s.id, [a.id, b.id, c.id], actor);
    await setAttendance(s.id, a.id, "PRESENT", actor);
    await setAttendance(s.id, b.id, "ABSENT", actor);

    const rows = await listSessionsWithCounts(event.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: "Sessão 1", status: "PLANNED", called: 3, present: 1, absent: 1, pending: 1, matches: 0 });
    expect(await getSessionSummary(s.id)).toMatchObject({ present: 1 });
  });

  it("valida transições de status", async () => {
    const event = await createTestEvent();
    const s = await createSession(event.id, { name: "S", date: new Date() }, actor);
    await setSessionStatus(s.id, "CHECK_IN", actor);
    await setSessionStatus(s.id, "RUNNING", actor);
    await expect(setSessionStatus(s.id, "PLANNED", actor)).rejects.toThrow(/Transição inválida/);
    await setSessionStatus(s.id, "FINISHED", actor);
    expect((await getSessionSummary(s.id))?.status).toBe("FINISHED");
  });

  it("PRESENT avança inscrição para TRYOUT_ACTIVE e grava audit; ABSENT não muda status", async () => {
    const event = await createTestEvent();
    const s = await createSession(event.id, { name: "S", date: new Date() }, actor);
    const a = await createTestRegistration(event.id, { nickname: "A", primaryPosition: "GK", status: "CONFIRMED" });
    const b = await createTestRegistration(event.id, { nickname: "B", primaryPosition: "ST", status: "CONFIRMED" });
    await callUpRegistrations(s.id, [a.id, b.id], actor);

    await setAttendance(s.id, a.id, "PRESENT", actor);
    await setAttendance(s.id, b.id, "ABSENT", actor);

    const regA = await prisma.tryoutRegistration.findUniqueOrThrow({ where: { id: a.id } });
    const regB = await prisma.tryoutRegistration.findUniqueOrThrow({ where: { id: b.id } });
    expect(regA.status).toBe("TRYOUT_ACTIVE");
    expect(regB.status).toBe("TRYOUT_PENDING");

    const players = await getSessionPlayers(s.id);
    expect(players.find((p) => p.registrationId === a.id)).toMatchObject({ attendance: "PRESENT" });
    expect(players.find((p) => p.registrationId === a.id)?.checkedAt).toBeInstanceOf(Date);

    const audits = await prisma.auditLog.findMany({ where: { action: "ATTENDANCE_SET" } });
    expect(audits).toHaveLength(2);

    await setAttendance(s.id, a.id, "PENDING", actor);
    const back = await getSessionPlayers(s.id);
    expect(back.find((p) => p.registrationId === a.id)).toMatchObject({ attendance: "PENDING", checkedAt: null });
  });

  it("PRESENT não rebaixa status já avançado", async () => {
    const event = await createTestEvent();
    const s = await createSession(event.id, { name: "S", date: new Date() }, actor);
    const a = await createTestRegistration(event.id, { nickname: "A", primaryPosition: "GK", status: "DRAFT_ELIGIBLE" });
    await callUpRegistrations(s.id, [a.id], actor);
    await setAttendance(s.id, a.id, "PRESENT", actor);
    const reg = await prisma.tryoutRegistration.findUniqueOrThrow({ where: { id: a.id } });
    expect(reg.status).toBe("DRAFT_ELIGIBLE");
  });

  it("marcar ausente do processo muda status da inscrição para ABSENT", async () => {
    const event = await createTestEvent();
    const s = await createSession(event.id, { name: "S", date: new Date() }, actor);
    const a = await createTestRegistration(event.id, { nickname: "A", primaryPosition: "GK" });
    await callUpRegistrations(s.id, [a.id], actor);
    await markAbsentFromProcess(s.id, a.id, actor);
    const reg = await prisma.tryoutRegistration.findUniqueOrThrow({ where: { id: a.id } });
    expect(reg.status).toBe("ABSENT");
    expect((await getSessionPlayers(s.id))[0].attendance).toBe("ABSENT");
  });

  it("presença exige convocação", async () => {
    const event = await createTestEvent();
    const s = await createSession(event.id, { name: "S", date: new Date() }, actor);
    const a = await createTestRegistration(event.id, { nickname: "A", primaryPosition: "GK" });
    await expect(setAttendance(s.id, a.id, "PRESENT", actor)).rejects.toThrow(/não está convocado/);
  });

  it("lista convocáveis: exclui já convocados, inativos e filtra por texto/posição", async () => {
    const event = await createTestEvent();
    const other = await createTestEvent("Outro");
    const s = await createSession(event.id, { name: "S", date: new Date() }, actor);
    const called = await createTestRegistration(event.id, { nickname: "Called", primaryPosition: "GK" });
    await createTestRegistration(event.id, { nickname: "Cut", primaryPosition: "ST", status: "REJECTED" });
    await createTestRegistration(other.id, { nickname: "Foreign", primaryPosition: "ST" });
    await createTestRegistration(event.id, { nickname: "Striker", primaryPosition: "ST", secondaryPosition: "WING" });
    await createTestRegistration(event.id, { nickname: "Winger", primaryPosition: "WING", discord: "wingman#1" });
    await callUpRegistrations(s.id, [called.id], actor);

    const all = await listCallableRegistrations(event.id, s.id);
    expect(all.map((r) => r.nickname).sort()).toEqual(["Striker", "Winger"]);

    const wings = await listCallableRegistrations(event.id, s.id, { position: "WING" });
    expect(wings.map((r) => r.nickname).sort()).toEqual(["Striker", "Winger"]);

    const byDiscord = await listCallableRegistrations(event.id, s.id, { q: "wingman" });
    expect(byDiscord.map((r) => r.nickname)).toEqual(["Winger"]);

    const byNick = await listCallableRegistrations(event.id, s.id, { q: "strik", position: "ST" });
    expect(byNick.map((r) => r.nickname)).toEqual(["Striker"]);
  });

  it("remover da sessão: recusa quem está escalado em partida", async () => {
    const event = await createTestEvent();
    const s = await createSession(event.id, { name: "S", date: new Date() }, actor);
    const a = await createTestRegistration(event.id, { nickname: "A", primaryPosition: "GK" });
    const b = await createTestRegistration(event.id, { nickname: "B", primaryPosition: "ST" });
    await callUpRegistrations(s.id, [a.id, b.id], actor);
    await setAttendance(s.id, a.id, "PRESENT", actor);
    const m = await createMatch(s.id, {}, actor);
    await assignMatchPlayer(m.id, a.id, "A", "GK", actor);

    await expect(removeFromSession(s.id, a.id, actor)).rejects.toThrow(/escalado/);
    await removeFromSession(s.id, b.id, actor);
    expect(await getSessionPlayers(s.id)).toHaveLength(1);
    expect((await listCallableRegistrations(event.id, s.id)).map((r) => r.id)).toEqual([b.id]);
  });
});
