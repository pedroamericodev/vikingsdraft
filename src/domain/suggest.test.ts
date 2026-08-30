import { describe, expect, it } from "vitest";
import { rankForPosition, suggestForPosition, type SuggestCandidate } from "./suggest";
import type { PositionSet } from "./positions";

function c(
  id: string,
  positions: [PositionSet["primaryPosition"], PositionSet["secondaryPosition"]?, PositionSet["tertiaryPosition"]?],
  extra: Partial<Omit<SuggestCandidate, "registrationId" | "positions">> = {},
): SuggestCandidate {
  return {
    registrationId: id,
    positions: {
      primaryPosition: positions[0],
      secondaryPosition: positions[1] ?? null,
      tertiaryPosition: positions[2] ?? null,
    },
    matchesPlayed: 0,
    evaluationsCount: 0,
    waitingSince: new Date("2026-01-01T10:00:00Z"),
    ...extra,
  };
}

describe("suggestForPosition", () => {
  it("prioriza nível da posição: primária > secundária > terciária", () => {
    const pool = [c("t", ["ST", "MID", "CDM"]), c("s", ["ST", "CDM"]), c("p", ["CDM"])];
    expect(rankForPosition("CDM", pool).map((x) => x.registrationId)).toEqual(["p", "s", "t"]);
  });

  it("exclui quem não joga a posição", () => {
    const pool = [c("gk", ["GK"]), c("st", ["ST", "WING"])];
    expect(suggestForPosition("CB", pool)).toBeNull();
    expect(suggestForPosition("WING", pool)?.registrationId).toBe("st");
  });

  it("no mesmo nível: menos partidas, depois menos avaliações, depois quem espera há mais tempo", () => {
    const older = new Date("2026-01-01T08:00:00Z");
    const newer = new Date("2026-01-01T12:00:00Z");
    const pool = [
      c("m2", ["CB"], { matchesPlayed: 2 }),
      c("m1e1", ["CB"], { matchesPlayed: 1, evaluationsCount: 1 }),
      c("m1e0-new", ["CB"], { matchesPlayed: 1, evaluationsCount: 0, waitingSince: newer }),
      c("m1e0-old", ["CB"], { matchesPlayed: 1, evaluationsCount: 0, waitingSince: older }),
    ];
    expect(rankForPosition("CB", pool).map((x) => x.registrationId)).toEqual(["m1e0-old", "m1e0-new", "m1e1", "m2"]);
  });

  it("nível vence quantidade de partidas", () => {
    const pool = [c("sec", ["MID", "ST"], { matchesPlayed: 0 }), c("pri", ["ST"], { matchesPlayed: 3 })];
    expect(suggestForPosition("ST", pool)?.registrationId).toBe("pri");
  });

  it("exclui marcados, ids em opts.exclude e duplicados", () => {
    const pool = [
      c("a", ["GK"], { excluded: true }),
      c("b", ["GK"]),
      c("b", ["GK"]),
      c("c", ["GK"], { matchesPlayed: 1 }),
    ];
    expect(rankForPosition("GK", pool).map((x) => x.registrationId)).toEqual(["b", "c"]);
    expect(suggestForPosition("GK", pool, { exclude: ["b"] })?.registrationId).toBe("c");
  });

  it("vaga livre (null) ignora o nível e ordena por oportunidade", () => {
    const pool = [c("x", ["ST"], { matchesPlayed: 1 }), c("y", ["GK"], { matchesPlayed: 0 })];
    expect(suggestForPosition(null, pool)?.registrationId).toBe("y");
  });
});
