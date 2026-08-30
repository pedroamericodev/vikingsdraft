import { describe, expect, it } from "vitest";
import {
  activeEvaluations,
  evaluationInputSchema,
  formatEvaluationLine,
  parseCriteria,
  roundOverall,
  summarizeEvaluations,
} from "./evaluation";

const d = (day: number) => new Date(2026, 0, day);

describe("summarizeEvaluations", () => {
  it("retorna vazio sem avaliações", () => {
    expect(summarizeEvaluations([])).toEqual({ count: 0, average: null, last: null, byPosition: [] });
  });

  it("calcula média, última e agregação por posição", () => {
    const s = summarizeEvaluations([
      { overall: 7.7, positionPlayed: "CDM", createdAt: d(1) },
      { overall: 8.4, positionPlayed: "MID", createdAt: d(3) },
      { overall: 8.0, positionPlayed: "CDM", createdAt: d(2) },
    ]);
    expect(s.count).toBe(3);
    expect(s.average).toBe(8.03);
    expect(s.last).toEqual({ overall: 8.4, positionPlayed: "MID", createdAt: d(3) });
    expect(s.byPosition).toEqual([
      { position: "CDM", count: 2, average: 7.85 },
      { position: "MID", count: 1, average: 8.4 },
    ]);
  });

  it("ignora avaliações com soft delete", () => {
    const s = summarizeEvaluations([
      { overall: 9, positionPlayed: "ST", createdAt: d(1) },
      { overall: 2, positionPlayed: "ST", createdAt: d(2), deletedAt: d(3) },
    ]);
    expect(s.count).toBe(1);
    expect(s.average).toBe(9);
    expect(s.last?.overall).toBe(9);
  });

  it("posição jogada inválida não entra em byPosition mas conta na média", () => {
    const s = summarizeEvaluations([
      { overall: 6, positionPlayed: null, createdAt: d(1) },
      { overall: 8, positionPlayed: "XYZ", createdAt: d(2) },
    ]);
    expect(s.average).toBe(7);
    expect(s.byPosition).toEqual([]);
    expect(s.last?.positionPlayed).toBeNull();
  });

  it("activeEvaluations ordena por data crescente", () => {
    const out = activeEvaluations([
      { overall: 1, positionPlayed: null, createdAt: d(5) },
      { overall: 2, positionPlayed: null, createdAt: "2026-01-01T00:00:00.000Z" },
    ]);
    expect(out.map((e) => e.overall)).toEqual([2, 1]);
  });
});

describe("parseCriteria / schemas", () => {
  it("lê JSON válido e descarta inválido", () => {
    expect(parseCriteria('{"passing":4,"vision":5}')).toEqual({ passing: 4, vision: 5 });
    expect(parseCriteria('{"passing":9}')).toEqual({});
    expect(parseCriteria("nope")).toEqual({});
    expect(parseCriteria(null)).toEqual({});
  });

  it("arredonda a nota geral para uma casa", () => {
    expect(roundOverall(7.66)).toBe(7.7);
    expect(evaluationInputSchema.parse({ registrationId: "r", criteria: { a: 3 }, overall: 8.25 }).overall).toBe(8.3);
  });

  it("rejeita critério fora de 1-5 e nota fora de 0-10", () => {
    expect(() => evaluationInputSchema.parse({ registrationId: "r", criteria: { a: 0 }, overall: 5 })).toThrow();
    expect(() => evaluationInputSchema.parse({ registrationId: "r", criteria: { a: 3 }, overall: 11 })).toThrow();
  });

  it("formata a linha de histórico", () => {
    expect(formatEvaluationLine({ sessionName: "Sessão 1", positionPlayed: "CDM", overall: 7.7 })).toBe("Sessão 1 · VOL · 7,7");
    expect(formatEvaluationLine({ sessionName: null, positionPlayed: null, overall: 8 })).toBe("Sem sessão · 8,0");
  });
});
