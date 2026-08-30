import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createTestEvent, createTestRegistration, resetDb } from "../../../tests/db";
import type { PlayerRegistrationInput } from "@/domain/player-input";
import {
  addPlayerNote,
  createRegistration,
  findDuplicatesForEvent,
  getRegistrationList,
  getRegistrationProfile,
  updateRegistration,
} from "./players";

const base: PlayerRegistrationInput = {
  name: "João",
  nickname: "Joao_ST",
  discord: "joao#1234",
  whatsapp: null,
  birthDate: null,
  city: null,
  state: null,
  eaId: "joao_ea",
  platform: "PS5",
  primaryPosition: "ST",
  secondaryPosition: "WING",
  tertiaryPosition: null,
  preferredFoot: "RIGHT",
  competitiveExperience: null,
  previousTeams: null,
  leaguesPlayed: null,
  achievements: null,
  availability: null,
  registrationSource: "ADMIN",
  notes: null,
};

describe("players service", () => {
  beforeEach(resetDb);

  it("cria Player + inscrição REGISTERED com histórico e audit", async () => {
    const event = await createTestEvent();
    const created = await createRegistration(event.id, base, "admin");
    const reg = await prisma.tryoutRegistration.findUniqueOrThrow({
      where: { id: created.id },
      include: { player: true, statusHistory: true },
    });
    expect(reg.status).toBe("REGISTERED");
    expect(reg.player.discord).toBe("joao#1234");
    expect(reg.statusHistory).toHaveLength(1);
    const audit = await prisma.auditLog.findFirst({ where: { action: "REGISTRATION_CREATED", entityId: created.id } });
    expect(audit).not.toBeNull();
  });

  it("bloqueia duplicado forte no evento, salvo allowDuplicate", async () => {
    const event = await createTestEvent();
    await createRegistration(event.id, base, "admin");
    await expect(createRegistration(event.id, { ...base, nickname: "Outro", discord: "@JOAO#1234" }, "admin")).rejects.toThrow(
      /Discord/,
    );
    const dups = await findDuplicatesForEvent(event.id, { nickname: "joaost", eaId: "JOAO_EA" });
    expect(dups[0]).toMatchObject({ reason: "EA_ID", inEvent: true });
    const forced = await createRegistration(event.id, { ...base, nickname: "Outro" }, "admin", { allowDuplicate: true });
    expect(forced.id).toBeTruthy();
  });

  it("lista com agregados, busca e filtro por posição em qualquer nível ordenado por nível", async () => {
    const event = await createTestEvent();
    const a = await createTestRegistration(event.id, { nickname: "Alfa", primaryPosition: "CDM", secondaryPosition: "MID" });
    const b = await createTestRegistration(event.id, { nickname: "Bravo", primaryPosition: "MID", secondaryPosition: "CDM" });
    const c = await createTestRegistration(event.id, { nickname: "Charlie", primaryPosition: "GK", tertiaryPosition: "CDM" });
    await createTestRegistration(event.id, { nickname: "Delta", primaryPosition: "ST" });

    const session = await prisma.tryoutSession.create({ data: { eventId: event.id, name: "S1", date: new Date() } });
    await prisma.tryoutSessionPlayer.create({ data: { sessionId: session.id, registrationId: a.id } });
    const match = await prisma.tryoutMatch.create({ data: { sessionId: session.id } });
    await prisma.tryoutMatchPlayer.create({ data: { matchId: match.id, registrationId: a.id, team: "A", position: "CDM" } });
    await prisma.evaluation.createMany({
      data: [
        { registrationId: a.id, criteria: "{}", overall: 7 },
        { registrationId: a.id, criteria: "{}", overall: 8 },
        { registrationId: a.id, criteria: "{}", overall: 1, deletedAt: new Date() },
      ],
    });

    const all = await getRegistrationList(event.id);
    expect(all.total).toBe(4);
    const alfa = all.rows.find((r) => r.id === a.id)!;
    expect(alfa).toMatchObject({ sessionCount: 1, matchCount: 1, evaluationCount: 2, averageScore: 7.5 });

    const vol = await getRegistrationList(event.id, { pos: "CDM", posLevel: "any" });
    expect(vol.rows.map((r) => [r.id, r.filteredLevel])).toEqual([
      [a.id, 1],
      [b.id, 2],
      [c.id, 3],
    ]);
    const volPrimary = await getRegistrationList(event.id, { pos: "CDM", posLevel: "primary" });
    expect(volPrimary.rows.map((r) => r.id)).toEqual([a.id]);

    const q = await getRegistrationList(event.id, { q: "CHAR" });
    expect(q.rows.map((r) => r.id)).toEqual([c.id]);
    const played = await getRegistrationList(event.id, { played: "yes" });
    expect(played.rows.map((r) => r.id)).toEqual([a.id]);
    expect((await getRegistrationList(event.id, { evaluated: "no" })).rows).toHaveLength(3);
  });

  it("perfil agrega avaliações, histórico e notas; edição atualiza Player e inscrição", async () => {
    const event = await createTestEvent();
    const created = await createRegistration(event.id, base, "admin");
    await addPlayerNote(created.id, "Chegou atrasado", "admin");
    await updateRegistration(created.id, { ...base, nickname: "Joao_GK", primaryPosition: "GK", secondaryPosition: null }, "admin");

    const profile = await getRegistrationProfile(created.id);
    expect(profile).not.toBeNull();
    expect(profile!.player.nickname).toBe("Joao_GK");
    expect(profile!.positions).toEqual({ primaryPosition: "GK", secondaryPosition: null, tertiaryPosition: null });
    expect(profile!.notes).toHaveLength(1);
    expect(profile!.statusHistory).toHaveLength(1);
    expect(profile!.averageScore).toBeNull();
    expect(profile!.finalPick).toBeNull();
  });
});
