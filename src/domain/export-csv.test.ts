import { describe, expect, it } from "vitest";
import { CSV_BOM, csvEscape, toCsv } from "./export-csv";

describe("export-csv", () => {
  it("escapa aspas, vírgulas, quebras de linha e espaços nas bordas", () => {
    expect(csvEscape('Zé "Bola"')).toBe('"Zé ""Bola"""');
    expect(csvEscape("a,b")).toBe('"a,b"');
    expect(csvEscape("linha1\nlinha2")).toBe('"linha1\nlinha2"');
    expect(csvEscape(" espaco ")).toBe('" espaco "');
    expect(csvEscape("simples")).toBe("simples");
  });

  it("null/undefined viram célula vazia; número, boolean e Date são serializados", () => {
    expect(csvEscape(null)).toBe("");
    expect(csvEscape(undefined)).toBe("");
    expect(csvEscape(3)).toBe("3");
    expect(csvEscape(true)).toBe("true");
    expect(csvEscape(new Date("2026-08-30T12:00:00.000Z"))).toBe("2026-08-30T12:00:00.000Z");
  });

  it("monta o documento com BOM, cabeçalho e CRLF", () => {
    const csv = toCsv(["a", "b"], [["1", null], ["x,y", 2]]);
    expect(csv).toBe(`${CSV_BOM}a,b\r\n1,\r\n"x,y",2\r\n`);
  });

  it("permite desligar o BOM", () => {
    expect(toCsv(["a"], [], { bom: false })).toBe("a\r\n");
  });
});
