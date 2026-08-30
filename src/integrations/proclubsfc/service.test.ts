import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { DomainError } from "@/lib/errors";
import { CSV_BOM } from "@/domain/export-csv";
import { createTestEvent, createTestRegistration, resetDb } from "../../../tests/db";
import { GET as draftResultGET } from "@/app/api/v1/events/[eventId]/draft-result/route";
import { GET as healthGET } from "@/app/api/v1/health/route";
import { exportDraft, getProClubsFCDraftResult, listExports, publishDraftResult } from "./service";
import { PROCLUBSFC_EXCLUDED_KEYS, type ProClubsFCDraftResultV1 } from "./types";

const PRIVATE_MARKERS = ["+55 21 9", "alpha#0001", "segredo do operador", "comentário confidencial"];

/**
 * Draft com 2 times, 2 picks CONFIRMED, 1 INVALIDATED e 1 PENDING. Os
 * jogadores recebem dados privados (contato, nota, avaliação) para provar que
 * nada disso chega ao payload.
 */
async function seedDraft(eventId: string, opts: { status?: string; finishedAt?: Date; name?: string } = {}) {
  const alpha = await createTestRegistration(eventId, {
    nickname: "Alpha",
    primaryPosition: "GK",
    secondaryPosition: "CB",
    status: "DRAFT_ELIGIBLE",
    discord: "alpha#0001",
  });
  const bravo = await createTestRegistration(eventId, { nickname: "Bravo", primaryPosition: "ST", status: "DRAFT_ELIGIBLE" });
  const charlie = await createTestRegistration(eventId, { nickname: "Charlie", primaryPosition: "MID", status: "DRAFT_ELIGIBLE" });
  const delta = await createTestRegistration(eventId, { nickname: "Delta", primaryPosition: "CDM", status: "DRAFT_ELIGIBLE" });

  await prisma.player.update({
    where: { id: alpha.playerId },
    data: { name: "Alpha Real", whatsapp: "+55 21 99999-0000", eaId: "alpha_ea", platform: "PS5", notes: "segredo do operador" },
  });
  await prisma.playerNote.create({ data: { registrationId: alpha.id, text: "segredo do operador" } });
  await prisma.evaluation.create({
    data: { registrationId: alpha.id, criteria: JSON.stringify({ passe: 5 }), overall: 9.5, comment: "comentário confidencial" },
  });

  const draft = await prisma.draft.create({
    data: {
      eventId,
      name: opts.name ?? "Draft Final",
      status: opts.status ?? "FINISHED",
      finishedAt: opts.finishedAt ?? new Date("2026-08-10T20:00:00.000Z"),
      teams: {
        create: [
          { name: "Time B", shortName: "TMB", draftOrder: 2 },
          { name: "Time A", shortName: "TMA", captain: "Cap A", draftOrder: 1 },
        ],
      },
    },
    include: { teams: true },
  });
  const teamA = draft.teams.find((t) => t.name === "Time A")!;
  const teamB = draft.teams.find((t) => t.name === "Time B")!;

  const pick = (teamId: string, registrationId: string, pickNumber: number, status: string) =>
    prisma.draftPick.create({
      data: {
        draftId: draft.id,
        teamId,
        registrationId,
        round: 1,
        pickNumber,
        status,
        activeKey: status === "INVALIDATED" ? null : `${draft.id}:${registrationId}`,
        invalidReason: status === "INVALIDATED" ? "DESISTIU" : null,
      },
    });
  await pick(teamA.id, alpha.id, 1, "CONFIRMED");
  await pick(teamB.id, bravo.id, 2, "CONFIRMED");
  await pick(teamA.id, charlie.id, 3, "INVALIDATED");
  await pick(teamB.id, delta.id, 4, "PENDING");

  return { draft, teamA, teamB, alpha, bravo };
}

function expectNoPrivateData(json: string) {
  for (const key of PROCLUBSFC_EXCLUDED_KEYS) expect(json, `chave proibida: ${key}`).not.toContain(`"${key}"`);
  for (const marker of PRIVATE_MARKERS) expect(json).not.toContain(marker);
  expect(json).not.toContain("DRAFT_ELIGIBLE");
  expect(json).not.toContain("INVALIDATED");
  expect(json).not.toContain("DESISTIU");
}

describe("getProClubsFCDraftResult", () => {
  beforeEach(resetDb);

  it("retorna null para evento inexistente ou sem draft finalizado", async () => {
    const event = await createTestEvent();
    expect(await getProClubsFCDraftResult("nao-existe")).toBeNull();
    expect(await getProClubsFCDraftResult(event.publicId)).toBeNull();
    await seedDraft(event.id, { status: "LIVE", finishedAt: undefined });
    expect(await getProClubsFCDraftResult(event.publicId)).toBeNull();
  });

  it("monta o payload do draft finalizado só com picks CONFIRMED e sem dados privados", async () => {
    const event = await createTestEvent();
    const { draft, teamA, teamB, alpha, bravo } = await seedDraft(event.id);

    const payload = await getProClubsFCDraftResult(event.publicId);
    expect(payload).not.toBeNull();
    expect(payload).toMatchObject({
      version: "1",
      eventId: event.publicId,
      eventSlug: event.slug,
      draftId: draft.publicId,
      draftName: "Draft Final",
      status: "FINISHED",
      completedAt: "2026-08-10T20:00:00.000Z",
    });
    expect(payload!.teams.map((t) => t.id)).toEqual([teamA.publicId, teamB.publicId]);
    expect(payload!.teams[0].players).toEqual([
      {
        id: alpha.player.publicId,
        externalId: alpha.player.publicId,
        name: "Alpha Real",
        nickname: "Alpha",
        eaId: "alpha_ea",
        platform: "PS5",
        positions: { primary: "GK", secondary: "CB", tertiary: null },
      },
    ]);
    expect(payload!.teams[1].players.map((p) => p.id)).toEqual([bravo.player.publicId]);

    const json = JSON.stringify(payload);
    expectNoPrivateData(json);
    expect(json).not.toContain(draft.id);
    expect(json).not.toContain(alpha.player.id);
    expect(json).not.toContain("Charlie");
    expect(json).not.toContain("Delta");
  });

  it("escolhe o draft FINISHED mais recente quando há mais de um", async () => {
    const event = await createTestEvent();
    await seedDraft(event.id, { name: "Antigo", finishedAt: new Date("2026-08-01T00:00:00.000Z") });
    const { draft } = await seedDraft(event.id, { name: "Recente", finishedAt: new Date("2026-08-15T00:00:00.000Z") });
    const payload = await getProClubsFCDraftResult(event.publicId);
    expect(payload?.draftId).toBe(draft.publicId);
    expect(payload?.draftName).toBe("Recente");
  });
});

describe("publishDraftResult / exportDraft / listExports", () => {
  beforeEach(resetDb);

  it("publica snapshot JSON para o proclubsfc com auditoria", async () => {
    const event = await createTestEvent();
    const { draft } = await seedDraft(event.id);

    const record = await publishDraftResult(draft.id, "admin");
    expect(record).toMatchObject({ eventId: event.id, draftId: draft.id, format: "json", target: "proclubsfc", actor: "admin" });
    const payload = JSON.parse(record.payload) as ProClubsFCDraftResultV1;
    expect(payload.draftId).toBe(draft.publicId);
    expect(payload.teams).toHaveLength(2);
    expectNoPrivateData(record.payload);

    const audit = await prisma.auditLog.findFirst({ where: { action: "INTEGRATION_PUBLISHED", entityId: draft.id } });
    expect(audit).not.toBeNull();
    expect(JSON.parse(audit!.payload!)).toMatchObject({ exportId: record.id, teams: 2, players: 2 });
  });

  it("recusa draft não finalizado ou inexistente", async () => {
    const event = await createTestEvent();
    const { draft } = await seedDraft(event.id, { status: "LIVE" });
    await expect(publishDraftResult(draft.id, "admin")).rejects.toBeInstanceOf(DomainError);
    await expect(exportDraft(draft.id, "csv", "admin")).rejects.toBeInstanceOf(DomainError);
    await expect(exportDraft("nao-existe", "csv", "admin")).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await prisma.integrationExport.count()).toBe(0);
  });

  it("exporta CSV com BOM, cabeçalho fixo e uma linha por pick confirmado", async () => {
    const event = await createTestEvent();
    const { draft, alpha } = await seedDraft(event.id);

    const file = await exportDraft(draft.id, "csv", "admin");
    expect(file.filename).toBe(`draft-${event.slug}-draft-final.csv`);
    expect(file.contentType).toContain("text/csv");
    expect(file.content.startsWith(CSV_BOM)).toBe(true);
    const lines = file.content.replace(CSV_BOM, "").trimEnd().split("\r\n");
    expect(lines[0]).toBe(
      "team,teamShortName,draftOrder,playerId,nickname,name,eaId,platform,primaryPosition,secondaryPosition,tertiaryPosition",
    );
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe(`Time A,TMA,1,${alpha.player.publicId},Alpha,Alpha Real,alpha_ea,PS5,GK,CB,`);
    expect(file.content).not.toContain("+55 21");
    expect(file.content).not.toContain("Charlie");

    expect(file.record).toMatchObject({ format: "csv", target: "download", draftId: draft.id, payload: file.content });
    const audit = await prisma.auditLog.findFirst({ where: { action: "EXPORT_CREATED", entityId: draft.id } });
    expect(audit).not.toBeNull();
  });

  it("exporta JSON idêntico ao payload público e lista o histórico do evento", async () => {
    const event = await createTestEvent();
    const other = await createTestEvent("Outra Peneira");
    const { draft } = await seedDraft(event.id);
    const { draft: otherDraft } = await seedDraft(other.id);

    const file = await exportDraft(draft.id, "json", "admin");
    expect(file.filename.endsWith(".json")).toBe(true);
    const parsed = JSON.parse(file.content) as ProClubsFCDraftResultV1;
    expect(parsed.draftId).toBe(draft.publicId);
    await publishDraftResult(draft.id, "admin");
    await exportDraft(otherDraft.id, "csv", "admin");

    const list = await listExports(event.id);
    expect(list.map((x) => x.target)).toEqual(["proclubsfc", "download"]);
    expect(list.every((x) => x.draft?.name === "Draft Final")).toBe(true);
    expect(await listExports(other.id)).toHaveLength(1);
  });
});

describe("GET /api/v1", () => {
  beforeEach(resetDb);

  const call = (eventId: string, headers: Record<string, string> = {}) =>
    draftResultGET(new Request(`http://localhost/api/v1/events/${eventId}/draft-result`, { headers }), {
      params: Promise.resolve({ eventId }),
    });

  it("health responde sem autenticação", async () => {
    const res = await healthGET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, version: "1" });
  });

  it("401 sem token ou com token errado", async () => {
    const event = await createTestEvent();
    await seedDraft(event.id);
    const noToken = await call(event.publicId);
    expect(noToken.status).toBe(401);
    expect(await noToken.json()).toMatchObject({ error: { code: "UNAUTHORIZED" } });
    const wrong = await call(event.publicId, { authorization: "Bearer nope" });
    expect(wrong.status).toBe(401);
  });

  it("404 para evento sem draft finalizado", async () => {
    const event = await createTestEvent();
    const res = await call(event.publicId, { authorization: "Bearer test-token" });
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: "NOT_FOUND" } });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("200 com payload v1 e headers de versão/cache", async () => {
    const event = await createTestEvent();
    const { draft } = await seedDraft(event.id);
    const res = await call(event.publicId, { authorization: "Bearer test-token" });
    expect(res.status).toBe(200);
    expect(res.headers.get("x-api-version")).toBe("1");
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = (await res.json()) as ProClubsFCDraftResultV1;
    expect(body.version).toBe("1");
    expect(body.draftId).toBe(draft.publicId);
    expectNoPrivateData(JSON.stringify(body));
  });
});
