import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createTestEvent, createTestRegistration, resetDb } from "../../../tests/db";
import { callUpRegistrations } from "./session-callups";
import { createSession, setAttendance } from "./sessions";
import {
  assignMatchPlayer,
  buildMatchLineups,
  createMatch,
  deleteMatch,
  endMatch,
  getMatchCandidates,
  getMatchLineup,
  listSessionMatches,
  removeMatchPlayer,
  startMatch,
  updateMatch,
  updateMatchPlayer,
} from "./matches";

const actor = "test";

async function setup() {
  const event = await createTestEvent();
  const session = await createSession(event.id, { name: "S", date: new Date() }, actor);
  const gk = await createTestRegistration(event.id, { nickname: "Goleiro", primaryPosition: "GK" });
  const st = await createTestRegistration(event.id, { nickname: "Atacante", primaryPosition: "ST", secondaryPosition: "WING" });
  const pending = await createTestRegistration(event.id, { nickname: "Pendente", primaryPosition: "CB" });
  const notCalled = await createTestRegistration(event.id, { nickname: "Fora", primaryPosition: "CB" });
  await callUpRegistrations(session.id, [gk.id, st.id, pending.id], actor);
  await setAttendance(session.id, gk.id, "PRESENT", actor);
  await setAttendance(session.id, st.id, "PRESENT", actor);
  const match = await createMatch(session.id, { name: "Teste 1" }, actor);
  return { event, session, gk, st, pending, notCalled, match };
}

describe("matches", () => {
  beforeEach(resetDb);

  it("cria partida com nome padrão sequencial e lista", async () => {
    const { session } = await setup();
    const m2 = await createMatch(session.id, {}, actor);
    const list = await listSessionMatches(session.id);
    expect(list.map((m) => m.name)).toEqual(["Teste 1", "Partida 2"]);
    expect(list[1].id).toBe(m2.id);
    expect(list[0]).toMatchObject({ teamAName: "Time A", teamBName: "Time B", playersCount: 0 });
  });

  it("escala presente, posição jogada pode diferir do cadastro", async () => {
    const { match, gk, st } = await setup();
    await assignMatchPlayer(match.id, gk.id, "A", "GK", actor);
    await assignMatchPlayer(match.id, st.id, "B", "MID", actor);
    const lineup = await getMatchLineup(match.id);
    expect(lineup?.A).toHaveLength(1);
    expect(lineup?.B[0]).toMatchObject({ registrationId: st.id, position: "MID", nickname: "Atacante" });
    expect(lineup?.B[0].positions.primaryPosition).toBe("ST");
  });

  it("recusa duplicado na mesma partida com erro legível", async () => {
    const { match, gk } = await setup();
    await assignMatchPlayer(match.id, gk.id, "A", "GK", actor);
    await expect(assignMatchPlayer(match.id, gk.id, "B", "CB", actor)).rejects.toThrow(/já está escalado/);
  });

  it("recusa quem não está presente ou não foi convocado", async () => {
    const { match, pending, notCalled } = await setup();
    await expect(assignMatchPlayer(match.id, pending.id, "A", "CB", actor)).rejects.toThrow(/PRESENTE/);
    await expect(assignMatchPlayer(match.id, notCalled.id, "A", "CB", actor)).rejects.toThrow(/não está convocado/);
  });

  it("partida de outra sessão não aceita o jogador", async () => {
    const { event, gk } = await setup();
    const other = await createSession(event.id, { name: "Outra", date: new Date() }, actor);
    const m = await createMatch(other.id, {}, actor);
    await expect(assignMatchPlayer(m.id, gk.id, "A", "GK", actor)).rejects.toThrow(/não está convocado/);
  });

  it("troca time/posição e remove", async () => {
    const { match, gk } = await setup();
    const mp = await assignMatchPlayer(match.id, gk.id, "A", "GK", actor);
    await updateMatchPlayer(mp.id, { team: "B", position: "CB" }, actor);
    let lineup = await getMatchLineup(match.id);
    expect(lineup?.A).toHaveLength(0);
    expect(lineup?.B[0]).toMatchObject({ team: "B", position: "CB" });
    await removeMatchPlayer(mp.id, actor);
    lineup = await getMatchLineup(match.id);
    expect(lineup?.B).toHaveLength(0);
  });

  it("iniciar/encerrar bloqueiam escalação após o fim; placar e notas", async () => {
    const { match, gk } = await setup();
    await startMatch(match.id, actor);
    await updateMatch(match.id, { scoreA: 2, scoreB: 1, notes: "ok" }, actor);
    await endMatch(match.id, actor);
    const lineup = await getMatchLineup(match.id);
    expect(lineup?.startedAt).toBeInstanceOf(Date);
    expect(lineup?.endedAt).toBeInstanceOf(Date);
    expect(lineup).toMatchObject({ scoreA: 2, scoreB: 1, notes: "ok" });
    await expect(assignMatchPlayer(match.id, gk.id, "A", "GK", actor)).rejects.toThrow(/encerrada/);
  });

  it("candidatos: só presentes, com contagem de partidas e exclusão dos já escalados", async () => {
    const { session, match, gk, st } = await setup();
    await assignMatchPlayer(match.id, gk.id, "A", "GK", actor);
    const candidates = await getMatchCandidates(session.id, match.id);
    expect(candidates.map((c) => c.registrationId).sort()).toEqual([gk.id, st.id].sort());
    expect(candidates.find((c) => c.registrationId === gk.id)).toMatchObject({ matchesPlayed: 1, excluded: true });
    expect(candidates.find((c) => c.registrationId === st.id)).toMatchObject({ matchesPlayed: 0, excluded: false });
  });

  it("monta times sem repetir jogador e só em partida vazia", async () => {
    const { event, session, match } = await setup();
    const extra = [];
    for (let i = 0; i < 10; i++) {
      extra.push(await createTestRegistration(event.id, { nickname: `P${i}`, primaryPosition: i % 2 ? "MID" : "CB" }));
    }
    await callUpRegistrations(session.id, extra.map((r) => r.id), actor);
    for (const r of extra) await setAttendance(session.id, r.id, "PRESENT", actor);

    const result = await buildMatchLineups(match.id, actor);
    expect(result.A + result.B).toBe(12);
    const lineup = await getMatchLineup(match.id);
    const ids = [...lineup!.A, ...lineup!.B].map((p) => p.registrationId);
    expect(new Set(ids).size).toBe(12);
    expect(lineup!.A.find((p) => p.position === "GK")?.nickname).toBe("Goleiro");

    await expect(buildMatchLineups(match.id, actor)).rejects.toThrow(/já tem escalação/);
    const audit = await prisma.auditLog.findFirst({ where: { action: "MATCH_LINEUPS_BUILT" } });
    expect(audit?.payload).toContain("seed");
  });

  it("exclui partida sem avaliações", async () => {
    const { session, match, gk } = await setup();
    await assignMatchPlayer(match.id, gk.id, "A", "GK", actor);
    await deleteMatch(match.id, actor);
    expect(await listSessionMatches(session.id)).toHaveLength(0);
  });
});
