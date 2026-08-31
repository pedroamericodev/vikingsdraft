import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createTestEvent, createTestRegistration, resetDb } from "../../../tests/db";
import {
  createSession,
  getSessionPlayers,
  getSessionSummary,
  listSessionsWithCounts,
  markAbsentFromProcess,
  setAttendance,
  setSessionStatus,
} from "./sessions";

const actor = "test";

describe("sessions", () => {
  beforeEach(resetDb);

  it("cria sessão com todos os jogadores ativos como participantes pendentes", async () => {
    const event = await createTestEvent();
    const a = await createTestRegistration(event.id, { nickname: "A", primaryPosition: "GK" });
    const b = await createTestRegistration(event.id, { nickname: "B", primaryPosition: "ST" });
    const c = await createTestRegistration(event.id, { nickname: "C", primaryPosition: "CB" });
    const inactive = await createTestRegistration(event.id, { nickname: "Fora", primaryPosition: "MID", status: "REJECTED" });
    const s = await createSession(event.id, { name: "Sessão 1", date: new Date("2026-09-01"), startTime: "20:00" }, actor);

    const participants = await getSessionPlayers(s.id);
    expect(participants.map((player) => player.registrationId).sort()).toEqual([a.id, b.id, c.id].sort());
    expect(participants.every((player) => player.attendance === "PENDING")).toBe(true);
    expect(participants.some((player) => player.registrationId === inactive.id)).toBe(false);
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: "SESSION_CREATED", entityId: s.id } });
    expect(audit.payload).toBe(JSON.stringify({ participantsCreated: 3 }));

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
    const a = await createTestRegistration(event.id, { nickname: "A", primaryPosition: "GK", status: "CONFIRMED" });
    const b = await createTestRegistration(event.id, { nickname: "B", primaryPosition: "ST", status: "CONFIRMED" });
    const s = await createSession(event.id, { name: "S", date: new Date() }, actor);

    await setAttendance(s.id, a.id, "PRESENT", actor);
    await setAttendance(s.id, b.id, "ABSENT", actor);

    const regA = await prisma.tryoutRegistration.findUniqueOrThrow({ where: { id: a.id } });
    const regB = await prisma.tryoutRegistration.findUniqueOrThrow({ where: { id: b.id } });
    expect(regA.status).toBe("TRYOUT_ACTIVE");
    expect(regB.status).toBe("CONFIRMED");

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
    const a = await createTestRegistration(event.id, { nickname: "A", primaryPosition: "GK", status: "DRAFT_ELIGIBLE" });
    const s = await createSession(event.id, { name: "S", date: new Date() }, actor);
    await setAttendance(s.id, a.id, "PRESENT", actor);
    const reg = await prisma.tryoutRegistration.findUniqueOrThrow({ where: { id: a.id } });
    expect(reg.status).toBe("DRAFT_ELIGIBLE");
  });

  it("marcar ausente do processo muda status da inscrição para ABSENT", async () => {
    const event = await createTestEvent();
    const a = await createTestRegistration(event.id, { nickname: "A", primaryPosition: "GK" });
    const s = await createSession(event.id, { name: "S", date: new Date() }, actor);
    await markAbsentFromProcess(s.id, a.id, actor);
    const reg = await prisma.tryoutRegistration.findUniqueOrThrow({ where: { id: a.id } });
    expect(reg.status).toBe("ABSENT");
    expect((await getSessionPlayers(s.id))[0].attendance).toBe("ABSENT");
  });

  it("presença exige que o jogador já existisse ao criar a sessão", async () => {
    const event = await createTestEvent();
    const s = await createSession(event.id, { name: "S", date: new Date() }, actor);
    const a = await createTestRegistration(event.id, { nickname: "A", primaryPosition: "GK" });
    await expect(setAttendance(s.id, a.id, "PRESENT", actor)).rejects.toThrow(/não participa/);
  });

});
