import { describe, expect, it } from "vitest";
import { buildLineups, DEFAULT_COMPOSITION } from "./lineup";
import { createRng } from "./rng";
import type { SuggestCandidate } from "./suggest";
import type { Position } from "./positions";

function c(id: string, primary: Position, secondary: Position | null = null, matchesPlayed = 0): SuggestCandidate {
  return {
    registrationId: id,
    positions: { primaryPosition: primary, secondaryPosition: secondary, tertiaryPosition: null },
    matchesPlayed,
    evaluationsCount: 0,
    waitingSince: new Date("2026-01-01T10:00:00Z"),
  };
}

describe("buildLineups", () => {
  it("nunca repete jogador entre os dois times", () => {
    const pool: SuggestCandidate[] = [];
    const positions: Position[] = ["GK", "CB", "CDM", "MID", "WING", "ST"];
    for (let i = 0; i < 30; i++) pool.push(c(`p${i}`, positions[i % positions.length], positions[(i + 1) % 6]));
    const { A, B } = buildLineups(DEFAULT_COMPOSITION, pool, createRng("seed"));
    const ids = [...A, ...B].map((x) => x.registrationId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(A).toHaveLength(11);
    expect(B).toHaveLength(11);
  });

  it("prioriza a primária e quem jogou menos", () => {
    const pool = [
      c("gk-sec", "CB", "GK"),
      c("gk-pri-tired", "GK", null, 2),
      c("gk-pri", "GK"),
      c("cb", "CB"),
    ];
    const { A, B } = buildLineups(["GK"], pool);
    expect(A[0]).toEqual({ registrationId: "gk-pri", position: "GK" });
    expect(B[0]).toEqual({ registrationId: "gk-pri-tired", position: "GK" });
  });

  it("vaga livre recebe a primária do escolhido e vaga sem candidato fica vazia", () => {
    const pool = [c("w", "WING"), c("s", "ST")];
    const { A, B } = buildLineups(["GK", null], pool);
    expect(A).toEqual([{ registrationId: "w", position: "WING" }]);
    expect(B).toEqual([{ registrationId: "s", position: "ST" }]);
  });

  it("alterna A/B para equilibrar", () => {
    const pool = [c("1", "ST"), c("2", "ST"), c("3", "ST"), c("4", "ST")];
    const { A, B } = buildLineups(["ST", "ST"], pool);
    expect(A.map((x) => x.registrationId)).toEqual(["1", "3"]);
    expect(B.map((x) => x.registrationId)).toEqual(["2", "4"]);
  });
});
