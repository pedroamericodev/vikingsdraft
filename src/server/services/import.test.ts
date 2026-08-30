import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createTestEvent, createTestRegistration, resetDb } from "../../../tests/db";
import { confirmImport, previewImport, type ImportRowInput } from "./import";

const CSV = [
  "nome;apelido;discord;ea id;plataforma;posição primária;secundária;terciária",
  "Ana;AnaGK;ana#1;ana_ea;PS5;GOL;GOL;PONTA",
  "Beto;BetoST;beto#2;;xbox;ATA;MEIA;",
  ";;;;;ZAG;;",
  "Caio;CaioVOL;caio#3;;;lateral;;",
  "Dup;DupX;existente#9;;;VOL;;",
  "Eva;EvaMC;beto#2;;;MC;;",
].join("\r\n");

describe("import service", () => {
  beforeEach(resetDb);

  it("preview classifica válidas, inválidas, avisos e duplicados", async () => {
    const event = await createTestEvent();
    await createTestRegistration(event.id, { nickname: "Existente", primaryPosition: "CB", discord: "existente#9" });

    const p = await previewImport(event.id, CSV);
    expect(p.headerErrors).toEqual([]);
    expect(p.total).toBe(6);
    expect(p.valid).toBe(4);
    expect(p.invalid).toBe(2);
    expect(p.existing).toBe(2);

    const ana = p.rows[0];
    expect(ana.values).toMatchObject({ primaryPosition: "GK", secondaryPosition: "WING", tertiaryPosition: null, platform: "PS5" });
    expect(ana.warnings.some((w) => w.includes("repetida"))).toBe(true);

    expect(p.rows[2].errors.map((e) => e.field)).toEqual(["nickname"]);
    expect(p.rows[3].errors[0].field).toBe("primaryPosition");

    const dup = p.rows[4];
    expect(dup.willSkip).toBe(true);
    expect(dup.duplicates[0]).toMatchObject({ reason: "DISCORD", inEvent: true });

    expect(p.rows[5].willSkip).toBe(true);
  });

  it("confirmação cria só as novas, pula existentes e audita totais", async () => {
    const event = await createTestEvent();
    await createTestRegistration(event.id, { nickname: "Existente", primaryPosition: "CB", discord: "existente#9" });
    const p = await previewImport(event.id, CSV);
    const rows: ImportRowInput[] = p.rows
      .filter((r) => r.values !== null)
      .map((r) => ({ line: r.line, ...r.values! }));

    const result = await confirmImport(event.id, rows, "admin");
    expect(result).toMatchObject({ total: 4, created: 2 });
    expect(result.skipped.map((s) => s.nickname).sort()).toEqual(["DupX", "EvaMC"]);

    const regs = await prisma.tryoutRegistration.findMany({
      where: { eventId: event.id },
      include: { player: true, statusHistory: true },
    });
    expect(regs).toHaveLength(3);
    const ana = regs.find((r) => r.player.nickname === "AnaGK")!;
    expect(ana.registrationSource).toBe("IMPORT");
    expect(ana.status).toBe("REGISTERED");
    expect(ana.statusHistory).toHaveLength(1);

    const audit = await prisma.auditLog.findFirst({ where: { action: "IMPORT_COMPLETED" } });
    expect(JSON.parse(audit!.payload!)).toEqual({ total: 4, created: 2, skipped: 2 });

    const again = await confirmImport(event.id, rows, "admin");
    expect(again.created).toBe(0);
    expect(again.skipped).toHaveLength(4);
  });

  it("cabeçalho sem nickname bloqueia; sem linhas válidas rejeita", async () => {
    const event = await createTestEvent();
    const p = await previewImport(event.id, "nome,posicao\nA,GK\n");
    expect(p.headerErrors.length).toBe(1);
    await expect(confirmImport(event.id, [], "admin")).rejects.toThrow(/Nenhuma linha/);
  });
});
