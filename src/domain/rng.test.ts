import { describe, expect, it } from "vitest";
import { createRng, generateSeed } from "./rng";

describe("rng", () => {
  it("é determinístico para a mesma seed", () => {
    const a = createRng("seed-1");
    const b = createRng("seed-1");
    const items = Array.from({ length: 30 }, (_, i) => i);
    expect(a.shuffle(items)).toEqual(b.shuffle(items));
    expect(a.int(100)).toBe(b.int(100));
  });

  it("seeds diferentes divergem", () => {
    const items = Array.from({ length: 30 }, (_, i) => i);
    expect(createRng("x").shuffle(items)).not.toEqual(createRng("y").shuffle(items));
  });

  it("gera seed hex de 32 chars", () => {
    expect(generateSeed()).toMatch(/^[0-9a-f]{32}$/);
  });
});
