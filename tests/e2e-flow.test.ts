import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { summarizeEvaluations } from "@/domain/evaluation";
import type { PlayerRegistrationInput } from "@/domain/player-input";
import { PROCLUBSFC_API_VERSION, type ProClubsFCDraftResultV1 } from "@/integrations/proclubsfc/types";
import { exportDraft, getProClubsFCDraftResult } from "@/integrations/proclubsfc/service";
import { GET as draftResultGET } from "@/app/api/v1/events/[eventId]/draft-result/route";
import { createEvent } from "@/server/services/events";
import { createRegistration } from "@/server/services/players";
import { changeRegistrationStatus } from "@/server/services/registration-status";
import { createSession, setAttendance } from "@/server/services/sessions";
import { callUpRegistrations } from "@/server/services/session-callups";
import { assignMatchPlayer, createMatch } from "@/server/services/matches";
import { createEvaluation, listRegistrationEvaluations } from "@/server/services/evaluations";
import {
  addTeam,
  confirmPick,
  createDraft,
  drawPick,
  drawTeamOrder,
  finishDraft,
  startDraft,
} from "@/server/services/draft";
import { createTestRegistration, resetDb } from "./db";

const ACTOR = "admin";

const PEDRO: PlayerRegistrationInput = {
  name: "Pedro Américo",
  nickname: "Pedro",
  discord: "pedro#0001",
  whatsapp: "+55 21 99999-0000",
  birthDate: null,
  city: "Rio de Janeiro",
  state: "RJ",
  eaId: "pedro_ea",
  platform: "PS5",
  primaryPosition: "CDM",
  secondaryPosition: "MID",
  tertiaryPosition: "CB",
  preferredFoot: null,
  competitiveExperience: null,
  previousTeams: null,
  leaguesPlayed: null,
  achievements: null,
  availability: null,
  registrationSource: "ADMIN",
  notes: null,
};

type Ctx = {
  eventId: string;
  eventPublicId: string;
  registrationId: string;
  sessionId: string;
  matchId: string;
  draftId: string;
  teamIds: string[];
};

const ctx = {} as Ctx;

async function registrationStatus(id: string): Promise<string> {
  const reg = await prisma.tryoutRegistration.findUniqueOrThrow({ where: { id }, select: { status: true } });
  return reg.status;
}

describe("fluxo completo: inscrição → peneira → avaliação → draft → export → API", () => {
  beforeAll(resetDb);

  it("cria o evento", async () => {
    const event = await createEvent({ name: "Peneira E2E" }, ACTOR);
    expect(event.slug).toBe("peneira-e2e");
    ctx.eventId = event.id;
    ctx.eventPublicId = event.publicId;
  });

  it("cadastra Pedro como VOL / MC / ZAG e confirma", async () => {
    const created = await createRegistration(ctx.eventId, PEDRO, ACTOR);
    ctx.registrationId = created.id;
    expect(await registrationStatus(created.id)).toBe("REGISTERED");

    await changeRegistrationStatus({ registrationId: created.id, newStatus: "CONFIRMED", actor: ACTOR });
    expect(await registrationStatus(created.id)).toBe("CONFIRMED");
  });

  it("cria sessão, convoca e faz check-in", async () => {
    const session = await createSession(ctx.eventId, { name: "Sessão 1", date: new Date("2026-09-05T00:00:00.000Z") }, ACTOR);
    ctx.sessionId = session.id;

    const callUp = await callUpRegistrations(session.id, [ctx.registrationId], ACTOR);
    expect(callUp).toEqual({ created: 1, skipped: [] });
    expect(await registrationStatus(ctx.registrationId)).toBe("TRYOUT_PENDING");

    const attendance = await setAttendance(session.id, ctx.registrationId, "PRESENT", ACTOR);
    expect(attendance.attendance).toBe("PRESENT");
    expect(await registrationStatus(ctx.registrationId)).toBe("TRYOUT_ACTIVE");
  });

  it("escala Pedro no time A jogando MC (posição diferente da primária)", async () => {
    const match = await createMatch(ctx.sessionId, {}, ACTOR);
    ctx.matchId = match.id;

    await assignMatchPlayer(match.id, ctx.registrationId, "A", "MID", ACTOR);
    const mp = await prisma.tryoutMatchPlayer.findUniqueOrThrow({
      where: { matchId_registrationId: { matchId: match.id, registrationId: ctx.registrationId } },
      include: { registration: { select: { primaryPosition: true } } },
    });
    expect(mp.team).toBe("A");
    expect(mp.position).toBe("MID");
    expect(mp.position).not.toBe(mp.registration.primaryPosition);
  });

  it("primeira avaliação → EVALUATED", async () => {
    const created = await createEvaluation(
      {
        registrationId: ctx.registrationId,
        matchId: ctx.matchId,
        positionPlayed: "MID",
        criteria: { passe: 4, visao: 4, posicionamento: 3 },
        overall: 7.7,
      },
      ACTOR,
    );
    expect(created.sessionId).toBe(ctx.sessionId);
    expect(created.isSecond).toBe(false);
    expect(await registrationStatus(ctx.registrationId)).toBe("EVALUATED");
  });

  it("segunda avaliação → EVALUATED com média 8.05", async () => {
    await changeRegistrationStatus({ registrationId: ctx.registrationId, newStatus: "SECOND_EVALUATION", actor: ACTOR });
    expect(await registrationStatus(ctx.registrationId)).toBe("SECOND_EVALUATION");

    const second = await createEvaluation(
      {
        registrationId: ctx.registrationId,
        sessionId: ctx.sessionId,
        positionPlayed: "MID",
        criteria: { passe: 5, visao: 4 },
        overall: 8.4,
        isSecond: true,
      },
      ACTOR,
    );
    expect(second.isSecond).toBe(true);
    expect(await registrationStatus(ctx.registrationId)).toBe("EVALUATED");

    const history = await listRegistrationEvaluations(ctx.registrationId);
    expect(history.map((e) => e.overall)).toEqual([7.7, 8.4]);
    const summary = summarizeEvaluations(history);
    expect(summary.count).toBe(2);
    expect(summary.average).toBe(8.05);
    expect(summary.byPosition).toEqual([{ position: "MID", count: 2, average: 8.05 }]);
  });

  it("aprova para o Draft e monta pool de 4 aptos", async () => {
    await changeRegistrationStatus({ registrationId: ctx.registrationId, newStatus: "DRAFT_ELIGIBLE", actor: ACTOR });
    expect(await registrationStatus(ctx.registrationId)).toBe("DRAFT_ELIGIBLE");

    await createTestRegistration(ctx.eventId, { nickname: "Bravo", primaryPosition: "GK", status: "DRAFT_ELIGIBLE" });
    await createTestRegistration(ctx.eventId, { nickname: "Charlie", primaryPosition: "ST", status: "DRAFT_ELIGIBLE" });
    await createTestRegistration(ctx.eventId, { nickname: "Delta", primaryPosition: "WING", status: "DRAFT_ELIGIBLE" });

    const eligible = await prisma.tryoutRegistration.count({ where: { eventId: ctx.eventId, status: "DRAFT_ELIGIBLE" } });
    expect(eligible).toBe(4);
  });

  it("cria draft RANDOM com 2 times, sorteia ordem e inicia", async () => {
    const draft = await createDraft({ eventId: ctx.eventId, name: "Draft E2E", mode: "RANDOM" }, ACTOR);
    ctx.draftId = draft.id;
    expect(draft.status).toBe("SETUP");

    const a = await addTeam(draft.id, { name: "Time A", shortName: "TMA" }, ACTOR);
    const b = await addTeam(draft.id, { name: "Time B", shortName: "TMB" }, ACTOR);
    ctx.teamIds = [a.id, b.id];

    const order = await drawTeamOrder(draft.id, ACTOR);
    expect(order.seed).toBeTruthy();
    expect([...order.order].sort()).toEqual([...ctx.teamIds].sort());
    expect(order.status).toBe("READY");

    await startDraft(draft.id, ACTOR);
    const live = await prisma.draft.findUniqueOrThrow({ where: { id: draft.id } });
    expect(live.status).toBe("LIVE");
    expect(live.startedAt).not.toBeNull();
  });

  it("sorteia e confirma até esvaziar o pool (2 por time, sem repetição)", async () => {
    for (let i = 1; i <= 4; i++) {
      const requestId = randomUUID();
      const pick = await drawPick(ctx.draftId, requestId, ACTOR);
      expect(pick.status).toBe("PENDING");
      expect(pick.pickNumber).toBe(i);
      expect(pick.seed).toBeTruthy();

      const drawn = await prisma.draftEvent.findFirst({
        where: { draftId: ctx.draftId, type: "PLAYER_DRAWN" },
        orderBy: { createdAt: "desc" },
      });
      expect(drawn).not.toBeNull();
      const payload = JSON.parse(drawn!.payload) as {
        seed: string;
        pickId: string;
        requestId: string;
        poolSnapshot: string[];
        result: string;
      };
      expect(payload.seed).toBe(pick.seed);
      expect(payload.pickId).toBe(pick.id);
      expect(payload.requestId).toBe(requestId);
      expect(payload.poolSnapshot).toHaveLength(4 - (i - 1));
      expect(payload.poolSnapshot).toContain(pick.registrationId);
      expect(payload.result).toBe(pick.registrationId);

      // Idempotência: mesmo requestId devolve o mesmo pick.
      const again = await drawPick(ctx.draftId, requestId, ACTOR);
      expect(again.id).toBe(pick.id);

      await confirmPick(pick.id, ACTOR);
      const confirmed = await prisma.draftPick.findUniqueOrThrow({ where: { id: pick.id } });
      expect(confirmed.status).toBe("CONFIRMED");
      expect(confirmed.confirmedAt).not.toBeNull();

      const assigned = await prisma.draftEvent.findFirst({
        where: { draftId: ctx.draftId, type: "PLAYER_ASSIGNED" },
        orderBy: { createdAt: "desc" },
      });
      expect(JSON.parse(assigned!.payload)).toMatchObject({ pickId: pick.id, registrationId: pick.registrationId });
    }

    const picks = await prisma.draftPick.findMany({ where: { draftId: ctx.draftId } });
    expect(picks).toHaveLength(4);
    expect(picks.every((p) => p.status === "CONFIRMED")).toBe(true);
    expect(new Set(picks.map((p) => p.registrationId)).size).toBe(4);
    for (const teamId of ctx.teamIds) {
      expect(picks.filter((p) => p.teamId === teamId)).toHaveLength(2);
    }
    expect(picks.some((p) => p.registrationId === ctx.registrationId)).toBe(true);
  });

  it("finaliza o draft", async () => {
    await finishDraft(ctx.draftId, ACTOR);
    const draft = await prisma.draft.findUniqueOrThrow({ where: { id: ctx.draftId } });
    expect(draft.status).toBe("FINISHED");
    expect(draft.finishedAt).not.toBeNull();

    const finished = await prisma.draftEvent.findFirst({ where: { draftId: ctx.draftId, type: "DRAFT_FINISHED" } });
    expect(finished).not.toBeNull();
    const payload = JSON.parse(finished!.payload) as { teams: { teamId: string; registrationIds: string[] }[] };
    expect(payload.teams).toHaveLength(2);
    expect(payload.teams.every((t) => t.registrationIds.length === 2)).toBe(true);
  });

  it("exporta JSON e CSV", async () => {
    const json = await exportDraft(ctx.draftId, "json", ACTOR);
    expect(json.filename).toBe("draft-peneira-e2e-draft-e2e.json");
    expect(json.contentType).toContain("application/json");
    const parsed = JSON.parse(json.content) as ProClubsFCDraftResultV1;
    expect(parsed.teams).toHaveLength(2);

    const csv = await exportDraft(ctx.draftId, "csv", ACTOR);
    expect(csv.filename).toBe("draft-peneira-e2e-draft-e2e.csv");
    expect(csv.content).toContain("Pedro");
    expect(csv.content).toContain("CDM");

    const exports = await prisma.integrationExport.findMany({ where: { eventId: ctx.eventId }, orderBy: { createdAt: "asc" } });
    expect(exports.map((e) => e.format)).toEqual(["json", "csv"]);
    expect(exports.every((e) => e.draftId === ctx.draftId && e.target === "download")).toBe(true);
    expect(exports[1].payload).toBe(csv.content);
  });

  it("expõe o resultado para o ProClubsFC sem dados privados", async () => {
    const payload = await getProClubsFCDraftResult(ctx.eventPublicId);
    expect(payload).not.toBeNull();
    expect(payload!.version).toBe(PROCLUBSFC_API_VERSION);
    expect(payload!.eventId).toBe(ctx.eventPublicId);
    expect(payload!.status).toBe("FINISHED");
    expect(payload!.teams).toHaveLength(2);
    expect(payload!.teams.map((t) => t.draftOrder).sort()).toEqual([1, 2]);

    const players = payload!.teams.flatMap((t) => t.players);
    expect(players).toHaveLength(4);
    const pedro = players.find((p) => p.nickname === "Pedro");
    expect(pedro).toBeDefined();
    expect(pedro!.positions).toEqual({ primary: "CDM", secondary: "MID", tertiary: "CB" });
    expect(pedro!.name).toBe("Pedro Américo");
    expect(pedro!.eaId).toBe("pedro_ea");

    const serialized = JSON.stringify(payload);
    for (const marker of ["whatsapp", "discord", "overall", "criteria", "pedro#0001", "+55 21 9"]) {
      expect(serialized).not.toContain(marker);
    }
  });

  it("GET /api/v1/events/{eventId}/draft-result exige Bearer e responde v1", async () => {
    const url = `http://x/api/v1/events/${ctx.eventPublicId}/draft-result`;
    const route = { params: Promise.resolve({ eventId: ctx.eventPublicId }) };

    const ok = await draftResultGET(new Request(url, { headers: { authorization: "Bearer test-token" } }), route);
    expect(ok.status).toBe(200);
    expect(ok.headers.get("X-API-Version")).toBe("1");
    const body = (await ok.json()) as ProClubsFCDraftResultV1;
    expect(body.eventId).toBe(ctx.eventPublicId);
    expect(body.teams.flatMap((t) => t.players)).toHaveLength(4);

    const noAuth = await draftResultGET(new Request(url), route);
    expect(noAuth.status).toBe(401);
  });

  it("histórico de status de Pedro segue a ordem do fluxo", async () => {
    const history = await prisma.registrationStatusHistory.findMany({
      where: { registrationId: ctx.registrationId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { previousStatus: true, newStatus: true },
    });
    const expected = [
      "REGISTERED",
      "CONFIRMED",
      "TRYOUT_PENDING",
      "TRYOUT_ACTIVE",
      "EVALUATED",
      "SECOND_EVALUATION",
      "EVALUATED",
      "DRAFT_ELIGIBLE",
    ];
    expect(history.map((h) => h.newStatus)).toEqual(expected);
    expect(history.map((h) => h.previousStatus)).toEqual([null, ...expected.slice(0, -1)]);
  });

  it("auditoria cobre status, avaliação, export e draft", async () => {
    const rows = await prisma.auditLog.findMany({ select: { action: true } });
    const actions = rows.map((r) => r.action);
    const count = (a: string) => actions.filter((x) => x === a).length;

    expect(count("REGISTRATION_STATUS_CHANGED")).toBe(7);
    expect(count("EVALUATION_CREATED")).toBe(2);
    expect(count("EXPORT_CREATED")).toBe(2);
    for (const a of ["DRAFT_CREATED", "DRAFT_ORDER_DRAWN", "DRAFT_STARTED", "DRAFT_PLAYER_DRAWN", "DRAFT_PLAYER_ASSIGNED", "DRAFT_FINISHED"]) {
      expect(count(a)).toBeGreaterThanOrEqual(1);
    }
  });
});
