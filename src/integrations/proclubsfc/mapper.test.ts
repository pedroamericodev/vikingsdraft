import { describe, expect, it } from "vitest";
import { CSV_BOM } from "@/domain/export-csv";
import { draftResultToCsv, draftResultToProClubsFC, type DraftResultSource } from "./mapper";
import { PROCLUBSFC_EXCLUDED_KEYS } from "./types";

const t0 = new Date("2026-08-01T10:00:00.000Z");

function player(n: number, extra: Partial<DraftResultSource["teams"][0]["picks"][0]["registration"]["player"]> = {}) {
  return {
    publicId: `player-${n}`,
    name: `Nome ${n}`,
    nickname: `nick${n}`,
    eaId: `ea${n}`,
    platform: "PS5",
    ...extra,
  };
}

/**
 * Fonte com campos "a mais" propositalmente (como um include generoso
 * devolveria) para provar que o mapper só copia o que o contrato permite.
 */
function source(): DraftResultSource {
  const leaky = {
    whatsapp: "+55 21 99999-0000",
    discord: "nick#0001",
    notes: "não pode vazar",
    status: "DRAFT_ELIGIBLE",
  };
  return {
    publicId: "draft-public",
    name: "Draft Principal",
    finishedAt: new Date("2026-08-02T20:00:00.000Z"),
    event: { publicId: "event-public", name: "Peneira 2026", slug: "peneira-2026" },
    teams: [
      {
        publicId: "team-b",
        name: "Time B",
        shortName: "TMB",
        captain: "Cap B",
        draftOrder: 2,
        createdAt: t0,
        picks: [
          {
            pickNumber: 2,
            registration: {
              ...leaky,
              primaryPosition: "ST",
              secondaryPosition: null,
              tertiaryPosition: null,
              player: { ...player(2), ...leaky, name: null, eaId: null, platform: null },
            },
          },
        ],
      },
      {
        publicId: "team-a",
        name: "Time A",
        shortName: null,
        captain: null,
        draftOrder: 1,
        createdAt: t0,
        picks: [
          {
            pickNumber: 3,
            registration: {
              ...leaky,
              primaryPosition: "CB",
              secondaryPosition: "CDM",
              tertiaryPosition: null,
              player: { ...player(3), ...leaky },
            },
          },
          {
            pickNumber: 1,
            registration: {
              ...leaky,
              primaryPosition: "GK",
              secondaryPosition: "CB",
              tertiaryPosition: "MID",
              player: { ...player(1), ...leaky },
            },
          },
        ],
      },
      {
        publicId: "team-c",
        name: "Time C (sem ordem)",
        shortName: "TMC",
        captain: null,
        draftOrder: null,
        createdAt: t0,
        picks: [],
      },
    ],
  };
}

describe("draftResultToProClubsFC", () => {
  const now = new Date("2026-08-30T12:00:00.000Z");
  const payload = draftResultToProClubsFC(source(), now);

  it("monta o payload v1 com ids públicos e datas ISO", () => {
    expect(payload).toMatchObject({
      version: "1",
      eventId: "event-public",
      eventName: "Peneira 2026",
      eventSlug: "peneira-2026",
      draftId: "draft-public",
      draftName: "Draft Principal",
      status: "FINISHED",
      completedAt: "2026-08-02T20:00:00.000Z",
      generatedAt: "2026-08-30T12:00:00.000Z",
    });
    expect(payload.teams[0].players[0]).toEqual({
      id: "player-1",
      externalId: "player-1",
      name: "Nome 1",
      nickname: "nick1",
      eaId: "ea1",
      platform: "PS5",
      positions: { primary: "GK", secondary: "CB", tertiary: "MID" },
    });
  });

  it("ordena times por draftOrder (nulos por último) e jogadores por pickNumber", () => {
    expect(payload.teams.map((t) => t.id)).toEqual(["team-a", "team-b", "team-c"]);
    expect(payload.teams[0].players.map((p) => p.id)).toEqual(["player-1", "player-3"]);
    expect(payload.teams[2].players).toEqual([]);
  });

  it("preserva null em posições secundária/terciária e campos opcionais", () => {
    const p = payload.teams[1].players[0];
    expect(p.positions).toEqual({ primary: "ST", secondary: null, tertiary: null });
    expect(p.name).toBeNull();
    expect(p.eaId).toBeNull();
    expect(p.platform).toBeNull();
  });

  it("não serializa nenhuma chave proibida nem status de inscrição", () => {
    const json = JSON.stringify(payload);
    for (const key of PROCLUBSFC_EXCLUDED_KEYS) {
      expect(json, `chave proibida: ${key}`).not.toContain(`"${key}"`);
    }
    expect(json).not.toContain("DRAFT_ELIGIBLE");
    expect(json).not.toContain("+55 21");
    expect(json).not.toContain("#0001");
    // O único "status" é o do draft.
    expect(json.match(/"status"/g)).toHaveLength(1);
  });

  it("rejeita posição fora do domínio", () => {
    const bad = source();
    bad.teams[0].picks[0].registration.primaryPosition = "LATERAL";
    expect(() => draftResultToProClubsFC(bad, now)).toThrow();
  });
});

describe("draftResultToCsv", () => {
  it("gera uma linha por jogador com as colunas na ordem do contrato", () => {
    const csv = draftResultToCsv(draftResultToProClubsFC(source()));
    const lines = csv.replace(CSV_BOM, "").trimEnd().split("\r\n");
    expect(lines[0]).toBe(
      "team,teamShortName,draftOrder,playerId,nickname,name,eaId,platform,primaryPosition,secondaryPosition,tertiaryPosition",
    );
    expect(lines).toHaveLength(4);
    expect(lines[1]).toBe("Time A,,1,player-1,nick1,Nome 1,ea1,PS5,GK,CB,MID");
    expect(lines[3]).toBe("Time B,TMB,2,player-2,nick2,,,,ST,,");
    expect(csv.startsWith(CSV_BOM)).toBe(true);
  });
});
