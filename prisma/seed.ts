import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

/**
 * Seed: evento "Peneira Vikings 2026" + os 119 jogadores da base atual
 * (prisma/seed-data/jogadores.csv, extraído da lista oficial de posições).
 * Idempotente: reexecutar não duplica (chave = nickname dentro do evento).
 */
const prisma = new PrismaClient();

const EVENT = { name: "Peneira Vikings 2026", slug: "peneira-vikings-2026", status: "REGISTRATION_OPEN" };

function parseCsv(text: string): Record<string, string>[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const header = lines[0].split(",");
  return lines.slice(1).map((line) => {
    const cells: string[] = [];
    let cur = "";
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQ) {
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') inQ = false;
        else cur += ch;
      } else if (ch === '"') inQ = true;
      else if (ch === ",") {
        cells.push(cur);
        cur = "";
      } else cur += ch;
    }
    cells.push(cur);
    return Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ""]));
  });
}

async function main() {
  const event = await prisma.tryoutEvent.upsert({
    where: { slug: EVENT.slug },
    update: {},
    create: EVENT,
  });

  const csv = readFileSync(path.join(__dirname, "seed-data", "jogadores.csv"), "utf8");
  const rows = parseCsv(csv);

  let created = 0;
  for (const row of rows) {
    const nickname = row.nickname.trim();
    const existing = await prisma.tryoutRegistration.findFirst({
      where: { eventId: event.id, player: { nickname } },
      select: { id: true },
    });
    if (existing) {
      await prisma.tryoutRegistration.update({
        where: { id: existing.id },
        data: { status: "DRAFT_ELIGIBLE" },
      });
      continue;
    }

    const primary = row.primaryPosition;
    // Repetições ("GK / GK / GK") viram null, mantendo a regra de posições distintas.
    const seen = new Set([primary]);
    const rest: string[] = [];
    for (const p of [row.secondaryPosition, row.tertiaryPosition]) {
      if (p && !seen.has(p)) {
        seen.add(p);
        rest.push(p);
      }
    }

    const player = await prisma.player.create({ data: { nickname } });
    await prisma.tryoutRegistration.create({
      data: {
        playerId: player.id,
        eventId: event.id,
        primaryPosition: primary,
        secondaryPosition: rest[0] ?? null,
        tertiaryPosition: rest[1] ?? null,
        registrationSource: "IMPORT",
        status: "DRAFT_ELIGIBLE",
        statusHistory: {
          create: { previousStatus: null, newStatus: "DRAFT_ELIGIBLE", reason: "seed DEV", actor: "seed" },
        },
      },
    });
    created++;
  }
  console.log(`Seed: evento "${event.name}", ${created} inscrições novas (${rows.length} na base).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
