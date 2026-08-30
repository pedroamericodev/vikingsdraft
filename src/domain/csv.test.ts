import { describe, expect, it } from "vitest";
import { detectDelimiter, mapHeaders, parseCsv, parseImportCsv, parsePlatform, IMPORT_TEMPLATE_CSV } from "./csv";

describe("parseCsv", () => {
  it("lê vírgula, aspas, aspas escapadas e CRLF", () => {
    const text = 'a,b,c\r\n1,"x, y","diz ""oi"""\r\n2,,\r\n';
    const t = parseCsv(text);
    expect(t.delimiter).toBe(",");
    expect(t.headers).toEqual(["a", "b", "c"]);
    expect(t.rows).toEqual([
      { line: 2, cells: ["1", "x, y", 'diz "oi"'] },
      { line: 3, cells: ["2", "", ""] },
    ]);
  });

  it("detecta ponto-e-vírgula e remove BOM", () => {
    const text = "﻿nome;nick;posicao\nJoão;Jo;GOL\n";
    const t = parseCsv(text);
    expect(t.delimiter).toBe(";");
    expect(t.headers).toEqual(["nome", "nick", "posicao"]);
    expect(t.rows[0].cells).toEqual(["João", "Jo", "GOL"]);
  });

  it("mantém quebra de linha dentro de aspas e numera a linha certa", () => {
    const text = 'a,b\n1,"linha 1\nlinha 2"\n2,x\n';
    const t = parseCsv(text);
    expect(t.rows[0].cells[1]).toBe("linha 1\nlinha 2");
    expect(t.rows[1].line).toBe(4);
  });

  it("ignora linhas vazias", () => {
    const t = parseCsv("a,b\n\n1,2\n,\n");
    expect(t.rows).toHaveLength(1);
  });

  it("detectDelimiter ignora separadores entre aspas", () => {
    expect(detectDelimiter('"a;b;c",d')).toBe(",");
    expect(detectDelimiter("a;b;c")).toBe(";");
    expect(detectDelimiter("a\tb")).toBe("\t");
  });
});

describe("mapHeaders", () => {
  it("aceita aliases em português, acento e caixa", () => {
    const m = mapHeaders(["Nome", "Apelido", "DISCORD", "Telefone", "EA ID", "Plataforma", "Posição Primária", "Secundária", "Terciária"]);
    expect(m.columns).toEqual([
      "name",
      "nickname",
      "discord",
      "whatsapp",
      "eaId",
      "platform",
      "primaryPosition",
      "secondaryPosition",
      "tertiaryPosition",
    ]);
    expect(m.missing).toEqual([]);
  });

  it("aponta obrigatórias ausentes e colunas desconhecidas", () => {
    const m = mapHeaders(["nome", "idade"]);
    expect(m.missing).toEqual(["nickname", "primaryPosition"]);
    expect(m.unknown).toEqual(["idade"]);
  });
});

describe("parsePlatform", () => {
  it("normaliza variações", () => {
    expect(parsePlatform("ps5")).toBe("PS5");
    expect(parsePlatform("PlayStation 5")).toBe("PS5");
    expect(parsePlatform("Xbox Series X")).toBe("XBOX");
    expect(parsePlatform("computador")).toBe("PC");
    expect(parsePlatform("switch")).toBeNull();
  });
});

describe("parseImportCsv", () => {
  it("lê o modelo oficial", () => {
    const r = parseImportCsv(IMPORT_TEMPLATE_CSV);
    expect(r.headerErrors).toEqual([]);
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0].values).toMatchObject({
      nickname: "Joao_ST",
      discord: "joao#1234",
      platform: "PS5",
      primaryPosition: "ST",
      secondaryPosition: "WING",
      tertiaryPosition: "MID",
    });
    expect(r.rows[1].values).toMatchObject({ primaryPosition: "GK", secondaryPosition: null, tertiaryPosition: null });
  });

  it("separa válidas de inválidas com erro por campo", () => {
    const csv = [
      "nick;posicao primaria;posicao secundaria",
      "A;GOL;",
      ";ZAG;",
      "C;lateral;",
      "D;ATA;xyz",
    ].join("\r\n");
    const r = parseImportCsv(csv);
    expect(r.rows).toHaveLength(4);
    expect(r.rows[0].values).not.toBeNull();
    expect(r.rows[1].errors).toEqual([{ field: "nickname", message: "Nickname é obrigatório." }]);
    expect(r.rows[2].errors[0].field).toBe("primaryPosition");
    expect(r.rows[3].errors[0].field).toBe("secondaryPosition");
    expect(r.rows.filter((x) => x.values).length).toBe(1);
  });

  it("posição repetida vira aviso, não erro; plataforma desconhecida vira aviso", () => {
    const r = parseImportCsv("nick,plataforma,primaria,secundaria,terciaria\nZ,wii,GOL,GOL,PONTA\n");
    const row = r.rows[0];
    expect(row.errors).toEqual([]);
    expect(row.values).toMatchObject({ primaryPosition: "GK", secondaryPosition: "WING", tertiaryPosition: null, platform: null });
    expect(row.warnings).toHaveLength(2);
  });

  it("cabeçalho sem coluna obrigatória bloqueia tudo", () => {
    const r = parseImportCsv("nome,discord\nA,b\n");
    expect(r.headerErrors.length).toBeGreaterThan(0);
    expect(r.rows).toEqual([]);
  });
});
