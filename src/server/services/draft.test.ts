import { beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { DomainError } from "@/lib/errors";
import { createRng } from "@/domain/rng";
import { pickRandom } from "@/domain/draft";
import { positionsOf, type Position } from "@/domain/positions";
import { createTestEvent, createTestRegistration, resetDb } from "../../../tests/db";
import {
  addTeam,
  confirmPick,
  createDraft,
  drawPick,
  drawTeamOrder,
  finishDraft,
  getDraftBoard,
  getDraftResult,
  invalidatePick,
  listDrafts,
  pauseDraft,
  removeConfirmedPick,
  removeTeam,
  resumeDraft,
  startDraft,
  updateDraftSettings,
} from "./draft";

const ACTOR = "admin";

const ROSTER: Array<[string, Position, Position | null, Position | null]> = [
  ["gk1", "GK", null, null],
  ["gk2", "GK", "CB", null],
  ["cb1", "CB", "CDM", null],
  ["cb2", "CB", null, null],
  ["cb3", "CB", "MID", "CDM"],
  ["cdm1", "CDM", "CB", null],
  ["cdm2", "CDM", "MID", null],
  ["mid1", "MID", "WING", null],
  ["mid2", "MID", "CDM", "ST"],
  ["mid3", "MID", null, null],
  ["wing1", "WING", "ST", null],
  ["wing2", "WING", "MID", null],
  ["st1", "ST", "WING", null],
  ["st2", "ST", null, null],
];

async function seedEvent(count = ROSTER.length) {
  const event = await createTestEvent();
  const regs = [];
  for (const [nick, p, s, t] of ROSTER.slice(0, count)) {
    regs.push(
      await createTestRegistration(event.id, {
        nickname: nick,
        primaryPosition: p,
        secondaryPosition: s,
        tertiaryPosition: t,
        status: "REGISTERED",
      }),
    );
  }
  // Quem já saiu do processo nunca pode aparecer no pool.
  await createTestRegistration(event.id, { nickname: "cut", primaryPosition: "ST", status: "REJECTED" });
  return { event, regs };
}

async function liveDraft(opts: { mode?: "RANDOM" | "BALANCED"; target?: number | null; teams?: number } = {}) {
  const { event, regs } = await seedEvent();
  const draft = await createDraft(
    { eventId: event.id, name: "Draft T", mode: opts.mode ?? "RANDOM", targetPerTeam: opts.target ?? null },
    ACTOR,
  );
  const n = opts.teams ?? 2;
  for (let i = 0; i < n; i++) await addTeam(draft.id, { name: `Time ${i + 1}`, shortName: `T${i + 1}` }, ACTOR);
  await drawTeamOrder(draft.id, ACTOR);
  await startDraft(draft.id, ACTOR);
  return { event, regs, draft };
}

async function drawAndConfirm(draftId: string) {
  const pick = await drawPick(draftId, randomUUID(), ACTOR);
  await confirmPick(pick.id, ACTOR);
  return pick;
}

beforeEach(resetDb);

describe("configuração", () => {
  it("forma o pool automaticamente com todos os status ativos", async () => {
    const event = await createTestEvent();
    const statuses = [
      "REGISTERED",
      "CONFIRMED",
      "TRYOUT_PENDING",
      "TRYOUT_ACTIVE",
      "EVALUATED",
      "SECOND_EVALUATION",
      "RESERVE",
      // Compatibilidade: registros legados continuam ativos, sem precisar de aprovação nova.
      "DRAFT_ELIGIBLE",
    ] as const;
    for (const [index, status] of statuses.entries()) {
      await createTestRegistration(event.id, { nickname: `ativo-${index}`, primaryPosition: "MID", status });
    }
    for (const [index, status] of ["REJECTED", "ABSENT", "WITHDRAWN"] as const) {
      await createTestRegistration(event.id, { nickname: `inativo-${index}`, primaryPosition: "MID", status });
    }

    const draft = await createDraft({ eventId: event.id, name: "Pool ativo", mode: "RANDOM" }, ACTOR);
    await addTeam(draft.id, { name: "A" }, ACTOR);
    await addTeam(draft.id, { name: "B" }, ACTOR);
    await drawTeamOrder(draft.id, ACTOR);

    const board = await getDraftBoard(draft.id);
    expect(board!.pool.total).toBe(statuses.length);
    expect(board!.pool.entries.map((entry) => entry.nickname).sort()).toEqual(
      statuses.map((_, index) => `ativo-${index}`).sort(),
    );
  });

  it("cria draft com evento DRAFT_CREATED e lista por evento", async () => {
    const { event } = await seedEvent(3);
    const draft = await createDraft({ eventId: event.id, name: "Draft 1", mode: "RANDOM", targetPerTeam: 5 }, ACTOR);
    const events = await prisma.draftEvent.findMany({ where: { draftId: draft.id } });
    expect(events.map((e) => e.type)).toEqual(["DRAFT_CREATED"]);
    const list = await listDrafts(event.id);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: "Draft 1", status: "SETUP", teamCount: 0, confirmedPicks: 0, slots: 0 });
  });

  it("sorteia a ordem e vira READY só com 2+ times, ordem e pool", async () => {
    const { event } = await seedEvent(3);
    const draft = await createDraft({ eventId: event.id, name: "Draft", mode: "RANDOM" }, ACTOR);
    const a = await addTeam(draft.id, { name: "A" }, ACTOR);
    await expect(drawTeamOrder(draft.id, ACTOR)).rejects.toBeInstanceOf(DomainError);
    const b = await addTeam(draft.id, { name: "B" }, ACTOR);
    expect((await prisma.draft.findUniqueOrThrow({ where: { id: draft.id } })).status).toBe("SETUP");

    const res = await drawTeamOrder(draft.id, ACTOR);
    expect(res.status).toBe("READY");
    expect([...res.order].sort()).toEqual([a.id, b.id].sort());
    const teams = await prisma.draftTeam.findMany({ where: { draftId: draft.id } });
    expect(teams.map((t) => t.draftOrder).sort()).toEqual([1, 2]);

    const ev = await prisma.draftEvent.findFirstOrThrow({ where: { draftId: draft.id, type: "ORDER_DRAWN" } });
    const payload = JSON.parse(ev.payload);
    expect(payload.seed).toBeTruthy();
    expect(payload.input.sort()).toEqual([a.id, b.id].sort());
    expect(payload.result).toEqual(res.order);

    // Time novo invalida a ordem → volta para SETUP.
    await addTeam(draft.id, { name: "C" }, ACTOR);
    expect((await prisma.draft.findUniqueOrThrow({ where: { id: draft.id } })).status).toBe("SETUP");
    await removeTeam(a.id, ACTOR);
    expect(await prisma.draftTeam.count({ where: { draftId: draft.id } })).toBe(2);
  });

  it("não inicia sem estar READY e bloqueia configuração após iniciar", async () => {
    const { event } = await seedEvent(3);
    const draft = await createDraft({ eventId: event.id, name: "Draft", mode: "RANDOM" }, ACTOR);
    await expect(startDraft(draft.id, ACTOR)).rejects.toBeInstanceOf(DomainError);
    await addTeam(draft.id, { name: "A" }, ACTOR);
    await addTeam(draft.id, { name: "B" }, ACTOR);
    await drawTeamOrder(draft.id, ACTOR);
    await startDraft(draft.id, ACTOR);
    await expect(updateDraftSettings(draft.id, { name: "X" }, ACTOR)).rejects.toBeInstanceOf(DomainError);
    await expect(addTeam(draft.id, { name: "C" }, ACTOR)).rejects.toBeInstanceOf(DomainError);
    const events = await prisma.draftEvent.findMany({ where: { draftId: draft.id }, orderBy: { createdAt: "asc" } });
    expect(events.map((e) => e.type)).toEqual(["DRAFT_CREATED", "ORDER_DRAWN", "DRAFT_STARTED"]);
  });
});

describe("sorteio RANDOM", () => {
  it("cria pick PENDING com trilha e é determinístico pela seed", async () => {
    const { draft } = await liveDraft();
    const pick = await drawPick(draft.id, randomUUID(), ACTOR);
    expect(pick.status).toBe("PENDING");
    expect(pick.pickNumber).toBe(1);
    expect(pick.round).toBe(1);
    expect(pick.activeKey).toBe(`${draft.id}:${pick.registrationId}`);

    const ev = await prisma.draftEvent.findFirstOrThrow({ where: { draftId: draft.id, type: "PLAYER_DRAWN" } });
    const payload = JSON.parse(ev.payload);
    expect(payload.seed).toBe(pick.seed);
    expect(payload.result).toBe(pick.registrationId);
    expect(payload.candidateSet).toEqual(payload.poolSnapshot);
    expect(payload.poolSnapshot).toHaveLength(ROSTER.length);

    // Reproduz o sorteio a partir da trilha: seed + pool na ordem gravada.
    const pool = payload.poolSnapshot.map((registrationId: string) => ({
      registrationId,
      primaryPosition: "GK" as const,
      secondaryPosition: null,
      tertiaryPosition: null,
    }));
    expect(pickRandom(pool, createRng(payload.seed)).result.registrationId).toBe(pick.registrationId);

    const audit = await prisma.auditLog.findFirst({ where: { action: "DRAFT_PLAYER_DRAWN", entityId: pick.id } });
    expect(audit).not.toBeNull();
  });

  it("mesmo requestId devolve o mesmo pick; segundo sorteio com PENDING falha", async () => {
    const { draft } = await liveDraft();
    const requestId = randomUUID();
    const a = await drawPick(draft.id, requestId, ACTOR);
    const b = await drawPick(draft.id, requestId, ACTOR);
    expect(b.id).toBe(a.id);
    await expect(drawPick(draft.id, randomUUID(), ACTOR)).rejects.toThrow(/Confirme ou invalide/);
    expect(await prisma.draftPick.count({ where: { draftId: draft.id } })).toBe(1);
  });

  it("confirmar avança o time e a rodada", async () => {
    const { draft } = await liveDraft({ teams: 2 });
    const board0 = await getDraftBoard(draft.id);
    const first = board0!.teams[0];
    const p1 = await drawPick(draft.id, randomUUID(), ACTOR);
    expect(p1.teamId).toBe(first.id);
    await confirmPick(p1.id, ACTOR);
    let d = await prisma.draft.findUniqueOrThrow({ where: { id: draft.id } });
    expect(d).toMatchObject({ currentTeamIndex: 1, round: 1 });

    const p2 = await drawPick(draft.id, randomUUID(), ACTOR);
    expect(p2.teamId).toBe(board0!.teams[1].id);
    expect(p2.pickNumber).toBe(2);
    await confirmPick(p2.id, ACTOR);
    d = await prisma.draft.findUniqueOrThrow({ where: { id: draft.id } });
    expect(d).toMatchObject({ currentTeamIndex: 0, round: 2 });

    const events = await prisma.draftEvent.findMany({ where: { draftId: draft.id, type: "PLAYER_ASSIGNED" } });
    expect(events).toHaveLength(2);
    await expect(confirmPick(p2.id, ACTOR)).rejects.toBeInstanceOf(DomainError);
  });

  it("jogador nunca repete entre times e o time nunca duplica", async () => {
    const { draft, regs } = await liveDraft({ teams: 3 });
    for (let i = 0; i < regs.length; i++) await drawAndConfirm(draft.id);
    await expect(drawPick(draft.id, randomUUID(), ACTOR)).rejects.toThrow(/Pool vazio/);

    const picks = await prisma.draftPick.findMany({ where: { draftId: draft.id, status: "CONFIRMED" } });
    expect(picks).toHaveLength(regs.length);
    expect(new Set(picks.map((p) => p.registrationId)).size).toBe(regs.length);
    expect(picks.some((p) => p.registrationId === undefined)).toBe(false);
    const board = await getDraftBoard(draft.id);
    expect(board!.pool.total).toBe(0);
    // Cortado nunca entrou.
    const cut = await prisma.tryoutRegistration.findFirstOrThrow({ where: { status: "REJECTED" } });
    expect(picks.some((p) => p.registrationId === cut.id)).toBe(false);
  });

  it("respeita o alvo por time e pula times completos", async () => {
    const { draft } = await liveDraft({ teams: 2, target: 2 });
    for (let i = 0; i < 4; i++) await drawAndConfirm(draft.id);
    await expect(drawPick(draft.id, randomUUID(), ACTOR)).rejects.toThrow(/atingiram o alvo/);
    const board = await getDraftBoard(draft.id);
    expect(board!.teams.map((t) => t.confirmedCount)).toEqual([2, 2]);
  });
});

describe("invalidação e remoção", () => {
  it("invalidar devolve ao pool e não avança o time", async () => {
    const { draft } = await liveDraft();
    const pick = await drawPick(draft.id, randomUUID(), ACTOR);
    await invalidatePick(pick.id, { reason: "CADASTRO_INCORRETO", note: "posição errada" }, ACTOR);

    const stored = await prisma.draftPick.findUniqueOrThrow({ where: { id: pick.id } });
    expect(stored).toMatchObject({ status: "INVALIDATED", activeKey: null, invalidReason: "CADASTRO_INCORRETO" });
    expect(stored.invalidatedAt).not.toBeNull();
    const d = await prisma.draft.findUniqueOrThrow({ where: { id: draft.id } });
    expect(d.currentTeamIndex).toBe(0);

    const board = await getDraftBoard(draft.id);
    expect(board!.pool.entries.some((e) => e.registrationId === pick.registrationId)).toBe(true);
    expect(board!.pendingPick).toBeNull();
    // Inscrição continua ativa no processo.
    const reg = await prisma.tryoutRegistration.findUniqueOrThrow({ where: { id: pick.registrationId } });
    expect(reg.status).toBe("REGISTERED");
    // O mesmo jogador pode ser sorteado de novo (activeKey liberado).
    const again = await drawPick(draft.id, randomUUID(), ACTOR);
    expect(again.pickNumber).toBe(2);
    expect(again.teamId).toBe(pick.teamId);
  });

  it("remover do processo muda o status da inscrição pelo caminho oficial", async () => {
    const { draft } = await liveDraft();
    const pick = await drawPick(draft.id, randomUUID(), ACTOR);
    await invalidatePick(pick.id, { reason: "DESISTIU", removeFromPool: true }, ACTOR);
    const reg = await prisma.tryoutRegistration.findUniqueOrThrow({ where: { id: pick.registrationId } });
    expect(reg.status).toBe("WITHDRAWN");
    const history = await prisma.registrationStatusHistory.findMany({ where: { registrationId: reg.id } });
    expect(history).toHaveLength(1);
    const board = await getDraftBoard(draft.id);
    expect(board!.pool.entries.some((e) => e.registrationId === pick.registrationId)).toBe(false);
    expect(board!.pool.total).toBe(ROSTER.length - 1);
  });

  it("remover confirmado libera a vaga sem reordenar", async () => {
    const { draft } = await liveDraft({ teams: 2 });
    const p1 = await drawAndConfirm(draft.id);
    await drawAndConfirm(draft.id);
    await removeConfirmedPick(p1.id, { reason: "DECISAO_ADMINISTRATIVA" }, ACTOR);
    const stored = await prisma.draftPick.findUniqueOrThrow({ where: { id: p1.id } });
    expect(stored).toMatchObject({ status: "INVALIDATED", activeKey: null });
    const board = await getDraftBoard(draft.id);
    expect(board!.teams[0].confirmedCount).toBe(0);
    expect(board!.teams[1].confirmedCount).toBe(1);
    expect(board!.pool.entries.some((e) => e.registrationId === p1.registrationId)).toBe(true);
    const ev = await prisma.draftEvent.findFirst({ where: { draftId: draft.id, type: "PLAYER_REMOVED" } });
    expect(ev).not.toBeNull();
    // Turno continua com o time 1 (rodada 2), que sorteia normalmente.
    const p3 = await drawPick(draft.id, randomUUID(), ACTOR);
    expect(p3.teamId).toBe(board!.teams[0].id);
    expect(p3.round).toBe(2);
  });
});

describe("BALANCED", () => {
  it("respeita a composição e prioriza a posição primária", async () => {
    const { draft } = await liveDraft({ mode: "BALANCED", teams: 2, target: 5 });
    for (let i = 0; i < 10; i++) await drawAndConfirm(draft.id);

    const board = await getDraftBoard(draft.id);
    const composition = board!.draft.composition;
    for (const team of board!.teams) {
      expect(team.players).toHaveLength(5);
      const byPos: Record<string, number> = {};
      for (const p of team.players) {
        expect(p.assignedPosition).not.toBeNull();
        expect(positionsOf(p.positions)).toContain(p.assignedPosition);
        byPos[p.assignedPosition!] = (byPos[p.assignedPosition!] ?? 0) + 1;
      }
      for (const [pos, n] of Object.entries(byPos)) expect(n).toBeLessThanOrEqual(composition[pos as Position] ?? 0);
    }

    const drawn = await prisma.draftEvent.findMany({ where: { draftId: draft.id, type: "PLAYER_DRAWN" } });
    for (const ev of drawn) {
      const payload = JSON.parse(ev.payload);
      expect(payload.mode).toBe("BALANCED");
      expect(payload.balanced.assignedPosition).toBeTruthy();
      expect(payload.candidateSet).toContain(payload.result);
      expect(payload.candidateSet.length).toBeLessThanOrEqual(payload.poolSnapshot.length);
    }
  });

  it("com composição GK:1 ST:1 cada time fecha com GK e ST primários", async () => {
    const { event } = await seedEvent();
    const draft = await createDraft(
      { eventId: event.id, name: "Bal", mode: "BALANCED", targetPerTeam: 2, composition: { GK: 1, ST: 1 } },
      ACTOR,
    );
    await addTeam(draft.id, { name: "A" }, ACTOR);
    await addTeam(draft.id, { name: "B" }, ACTOR);
    await drawTeamOrder(draft.id, ACTOR);
    await startDraft(draft.id, ACTOR);
    for (let i = 0; i < 4; i++) await drawAndConfirm(draft.id);

    const board = await getDraftBoard(draft.id);
    for (const team of board!.teams) {
      expect(team.players.map((p) => p.assignedPosition).sort()).toEqual(["GK", "ST"]);
      for (const p of team.players) expect(p.positions.primaryPosition).toBe(p.assignedPosition);
    }
    const drawn = await prisma.draftEvent.findMany({ where: { draftId: draft.id, type: "PLAYER_DRAWN" } });
    for (const ev of drawn) expect(JSON.parse(ev.payload).balanced.level).toBe(1);
  });
});

describe("ciclo de vida", () => {
  it("pausa/retoma e recusa sorteio pausado", async () => {
    const { draft } = await liveDraft();
    await pauseDraft(draft.id, ACTOR);
    await expect(drawPick(draft.id, randomUUID(), ACTOR)).rejects.toBeInstanceOf(DomainError);
    await resumeDraft(draft.id, ACTOR);
    await drawPick(draft.id, randomUUID(), ACTOR);
    const events = await prisma.draftEvent.findMany({ where: { draftId: draft.id }, orderBy: { createdAt: "asc" } });
    expect(events.map((e) => e.type)).toContain("DRAFT_PAUSED");
    expect(events.map((e) => e.type)).toContain("DRAFT_RESUMED");
  });

  it("finalizar com PENDING falha; sem PENDING gera resumo e resultado", async () => {
    const { draft } = await liveDraft({ teams: 2 });
    await drawAndConfirm(draft.id);
    const pending = await drawPick(draft.id, randomUUID(), ACTOR);
    await expect(finishDraft(draft.id, ACTOR)).rejects.toThrow(/Confirme ou invalide/);
    await confirmPick(pending.id, ACTOR);
    await finishDraft(draft.id, ACTOR);

    const d = await prisma.draft.findUniqueOrThrow({ where: { id: draft.id } });
    expect(d.status).toBe("FINISHED");
    expect(d.finishedAt).not.toBeNull();
    const ev = await prisma.draftEvent.findFirstOrThrow({ where: { draftId: draft.id, type: "DRAFT_FINISHED" } });
    const payload = JSON.parse(ev.payload);
    expect(payload.teams).toHaveLength(2);
    expect(payload.teams.map((t: { registrationIds: string[] }) => t.registrationIds.length)).toEqual([1, 1]);

    const result = await getDraftResult(draft.id);
    expect(result!.draft.status).toBe("FINISHED");
    expect(result!.teams.flatMap((t) => t.players)).toHaveLength(2);
    expect(result!.teams[0].players[0].player.nickname).toBeTruthy();
    await expect(drawPick(draft.id, randomUUID(), ACTOR)).rejects.toBeInstanceOf(DomainError);
  });
});
