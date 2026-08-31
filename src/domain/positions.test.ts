import { describe, expect, it } from "vitest";
import {
  formatPositions,
  normalizePositionSet,
  parsePosition,
  positionLevel,
  positionSetSchema,
  validatePositionSet,
} from "./positions";

describe("positions", () => {
  it("reconhece códigos, labels e variações", () => {
    expect(parsePosition("GK")).toBe("GK");
    expect(parsePosition("gol")).toBe("GK");
    expect(parsePosition("Meio Campo")).toBe("MID");
    expect(parsePosition("ALA OU PONTA")).toBe("WING");
    expect(parsePosition("Atacante ")).toBe("ST");
    expect(parsePosition("—")).toBeNull();
    expect(parsePosition("lateral")).toBe("FB");
    expect(parsePosition("LD")).toBe("FB");
    expect(parsePosition("MEI")).toBe("CAM");
    expect(parsePosition("PD")).toBe("RW");
  });

  it("nível por prioridade: primária > secundária > terciária", () => {
    const set = { primaryPosition: "CDM", secondaryPosition: "MID", tertiaryPosition: "CB" } as const;
    expect(positionLevel(set, "CDM")).toBe(1);
    expect(positionLevel(set, "MID")).toBe(2);
    expect(positionLevel(set, "CB")).toBe(3);
    expect(positionLevel(set, "ST")).toBeNull();
    expect(formatPositions(set)).toBe("VOL • MC • ZAG");
  });

  it("rejeita posições repetidas", () => {
    expect(
      validatePositionSet({ primaryPosition: "GK", secondaryPosition: "GK", tertiaryPosition: null }),
    ).toHaveLength(1);
    expect(
      positionSetSchema.safeParse({ primaryPosition: "ST", secondaryPosition: "WING", tertiaryPosition: "WING" })
        .success,
    ).toBe(false);
  });

  it("normaliza repetições da base real para null com aviso", () => {
    const { set, warnings } = normalizePositionSet({
      primaryPosition: "GK",
      secondaryPosition: "GK",
      tertiaryPosition: "WING",
    });
    expect(set).toEqual({ primaryPosition: "GK", secondaryPosition: "WING", tertiaryPosition: null });
    expect(warnings).toHaveLength(1);
  });
});
