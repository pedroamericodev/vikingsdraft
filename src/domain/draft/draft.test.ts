import { describe, expect, it } from "vitest";
import { createRng } from "@/domain/rng";
import type { Position } from "@/domain/positions";
import {
  assignTeamPositions,
  buildPool,
  countByPrimary,
  DEFAULT_COMPOSITION,
  drawOrder,
  missingPositions,
  nextTurn,
  parseComposition,
  pickBalanced,
  pickRandom,
  type PoolEntry,
} from "./index";

function entry(id: string, p: Position, s: Position | null = null, t: Position | null = null): PoolEntry {
  return { registrationId: id, primaryPosition: p, secondaryPosition: s, tertiaryPosition: t };
}

const pool: PoolEntry[] = [
  entry("r1", "GK"),
  entry("r2", "CB", "CDM"),
  entry("r3", "CB"),
  entry("r4", "CDM", "MID", "CB"),
  entry("r5", "MID", "WING"),
  entry("r6", "WING", "ST"),
  entry("r7", "ST", "WING"),
  entry("r8", "ST"),
  entry("r9", "MID", "GK"),
];

describe("buildPool", () => {
  it("remove quem tem pick ativo e ordena por id", () => {
    const shuffled = [pool[3], pool[0], pool[2], pool[1]];
    const out = buildPool(shuffled, ["r3"]);
    expect(out.map((e) => e.registrationId)).toEqual(["r1", "r2", "r4"]);
  });

  it("conta por primária na ordem canônica", () => {
    expect(countByPrimary(pool)).toEqual({
      GK: 1,
      CB: 2,
      FB: 0,
      WING: 1,
      CDM: 1,
      MID: 2,
      RM: 0,
      LM: 0,
      CAM: 0,
      RW: 0,
      LW: 0,
      ST: 2,
    });
  });
});

describe("pickRandom", () => {
  it("é determinístico para a mesma seed e mesmo pool", () => {
    const a = pickRandom(pool, createRng("seed-x"));
    const b = pickRandom(pool, createRng("seed-x"));
    expect(a.result.registrationId).toBe(b.result.registrationId);
    expect(a.candidateSet).toEqual(pool.map((e) => e.registrationId));
  });

  it("muda com a seed", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 30; i++) seen.add(pickRandom(pool, createRng(`s${i}`)).result.registrationId);
    expect(seen.size).toBeGreaterThan(1);
  });

  it("recusa pool vazio", () => {
    expect(() => pickRandom([], createRng("s"))).toThrow();
  });
});

describe("pickBalanced", () => {
  it("prioriza quem joga a posição em falta como primária", () => {
    // Time só precisa de GK: r1 (GK primária) vence r9 (GK secundária).
    const res = pickBalanced(pool, [], { GK: 1 }, createRng("s"));
    expect(res.candidateSet).toEqual(["r1"]);
    expect(res.result.registrationId).toBe("r1");
    expect(res.assignedPosition).toBe("GK");
    expect(res.level).toBe(1);
    expect(res.fallback).toBe(false);
  });

  it("cai para secundária quando ninguém tem a posição como primária", () => {
    const withoutGk = pool.filter((e) => e.registrationId !== "r1");
    const res = pickBalanced(withoutGk, [], { GK: 1 }, createRng("s"));
    expect(res.candidateSet).toEqual(["r9"]);
    expect(res.assignedPosition).toBe("GK");
    expect(res.level).toBe(2);
  });

  it("considera o que o time já tem", () => {
    // Composição CB:2, time já tem 1 CB → ainda precisa de 1 CB.
    const res = pickBalanced(pool, ["CB"], { CB: 2 }, createRng("s"));
    expect(res.candidateSet.sort()).toEqual(["r2", "r3"]);
    // Composição atendida → pool inteiro.
    const full = pickBalanced(pool, ["CB", "CB"], { CB: 2 }, createRng("s"));
    expect(full.fallback).toBe(true);
    expect(full.candidateSet).toHaveLength(pool.length);
  });

  it("cai no pool inteiro quando ninguém joga o que falta", () => {
    const noGk = pool.filter((e) => !["r1", "r9"].includes(e.registrationId));
    const res = pickBalanced(noGk, [], { GK: 1 }, createRng("s"));
    expect(res.fallback).toBe(true);
    expect(res.candidateSet).toHaveLength(noGk.length);
    expect(res.assignedPosition).toBe(res.result.primaryPosition);
  });

  it("é determinístico pela seed", () => {
    const a = pickBalanced(pool, [], DEFAULT_COMPOSITION, createRng("k"));
    const b = pickBalanced(pool, [], DEFAULT_COMPOSITION, createRng("k"));
    expect(a.result.registrationId).toBe(b.result.registrationId);
  });

  it("assignTeamPositions reproduz as decisões do sorteio", () => {
    const composition = { GK: 1, CB: 1 };
    const picks: PoolEntry[] = [];
    const positions: Position[] = [];
    let remaining = [...pool];
    for (let i = 0; i < 3; i++) {
      const res = pickBalanced(remaining, positions, composition, createRng(`t${i}`));
      picks.push(res.result);
      positions.push(res.assignedPosition);
      remaining = remaining.filter((e) => e.registrationId !== res.result.registrationId);
    }
    expect(assignTeamPositions(picks, composition)).toEqual(positions);
  });
});

describe("composition helpers", () => {
  it("parseComposition aceita JSON válido e cai no padrão se inválido", () => {
    expect(parseComposition('{"GK":1,"ST":3}')).toEqual({ GK: 1, ST: 3 });
    expect(parseComposition("{bad")).toEqual(DEFAULT_COMPOSITION);
    expect(parseComposition('{"XX":1}')).toEqual(DEFAULT_COMPOSITION);
    expect(parseComposition(null)).toEqual(DEFAULT_COMPOSITION);
  });

  it("missingPositions repete a posição pelo que falta", () => {
    expect(missingPositions({ CB: 2, ST: 1 }, ["CB"])).toEqual(["CB", "ST"]);
    expect(missingPositions({ CB: 1 }, ["CB", "CB"])).toEqual([]);
  });
});

describe("order", () => {
  it("drawOrder embaralha de forma determinística", () => {
    const teams = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
    const a = drawOrder(teams, createRng("o"));
    const b = drawOrder(teams, createRng("o"));
    expect(a).toEqual(b);
    expect(a.map((t) => t.id).sort()).toEqual(["a", "b", "c", "d"]);
  });

  it("nextTurn avança em ordem fixa e vira a rodada", () => {
    expect(nextTurn({ round: 1, currentTeamIndex: 0 }, 3)).toEqual({ round: 1, currentTeamIndex: 1 });
    expect(nextTurn({ round: 1, currentTeamIndex: 2 }, 3)).toEqual({ round: 2, currentTeamIndex: 0 });
  });

  it("nextTurn pula times completos", () => {
    const full = (i: number) => i === 1;
    expect(nextTurn({ round: 1, currentTeamIndex: 0 }, 3, full)).toEqual({ round: 1, currentTeamIndex: 2 });
    // Todos completos: devolve o próximo mesmo assim.
    expect(nextTurn({ round: 1, currentTeamIndex: 0 }, 2, () => true)).toEqual({ round: 2, currentTeamIndex: 0 });
  });
});
