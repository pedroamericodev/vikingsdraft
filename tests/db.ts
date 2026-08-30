import { prisma } from "@/lib/prisma";

/** Limpa todas as tabelas (ordem respeita FKs via cascade). */
export async function resetDb() {
  await prisma.auditLog.deleteMany();
  await prisma.integrationExport.deleteMany();
  await prisma.draftEvent.deleteMany();
  await prisma.draftPick.deleteMany();
  await prisma.draftTeam.deleteMany();
  await prisma.draft.deleteMany();
  await prisma.evaluation.deleteMany();
  await prisma.tryoutMatchPlayer.deleteMany();
  await prisma.tryoutMatch.deleteMany();
  await prisma.tryoutSessionPlayer.deleteMany();
  await prisma.tryoutSession.deleteMany();
  await prisma.playerNote.deleteMany();
  await prisma.registrationStatusHistory.deleteMany();
  await prisma.tryoutRegistration.deleteMany();
  await prisma.tryoutEvent.deleteMany();
  await prisma.player.deleteMany();
}

export async function createTestEvent(name = "Peneira Teste") {
  return prisma.tryoutEvent.create({
    data: { name, slug: name.toLowerCase().replace(/\s+/g, "-") + "-" + Date.now(), status: "TRYOUT_RUNNING" },
  });
}

export async function createTestRegistration(
  eventId: string,
  input: {
    nickname: string;
    primaryPosition: string;
    secondaryPosition?: string | null;
    tertiaryPosition?: string | null;
    status?: string;
    discord?: string;
  },
) {
  const player = await prisma.player.create({
    data: { nickname: input.nickname, discord: input.discord ?? `${input.nickname.toLowerCase()}#0001` },
  });
  return prisma.tryoutRegistration.create({
    data: {
      playerId: player.id,
      eventId,
      primaryPosition: input.primaryPosition,
      secondaryPosition: input.secondaryPosition ?? null,
      tertiaryPosition: input.tertiaryPosition ?? null,
      status: input.status ?? "CONFIRMED",
    },
    include: { player: true },
  });
}
