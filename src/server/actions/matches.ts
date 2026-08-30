"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { actionResult, DomainError } from "@/lib/errors";
import { matchTeamSchema } from "@/domain/statuses";
import { positionSchema } from "@/domain/positions";
import { prisma } from "@/lib/prisma";
import {
  assignMatchPlayer,
  buildMatchLineups,
  createMatch,
  deleteMatch,
  endMatch,
  removeMatchPlayer,
  reopenMatch,
  startMatch,
  updateMatch,
  updateMatchPlayer,
} from "@/server/services/matches";

const id = z.string().min(1);

function revalidateSession(sessionId: string) {
  revalidatePath("/admin/peneira");
  revalidatePath(`/admin/peneira/sessoes/${sessionId}`);
}

async function sessionOfMatch(matchId: string): Promise<string> {
  const m = await prisma.tryoutMatch.findUnique({ where: { id: matchId }, select: { sessionId: true } });
  if (!m) throw new DomainError("Partida não encontrada.");
  return m.sessionId;
}

const createMatchSchema = z.object({
  name: z.string().trim().max(80).optional(),
  teamAName: z.string().trim().max(40).optional(),
  teamBName: z.string().trim().max(40).optional(),
});

export async function createMatchAction(sessionId: string, input: z.input<typeof createMatchSchema>) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const data = createMatchSchema.parse(input);
    const match = await createMatch(id.parse(sessionId), data, actor);
    revalidateSession(sessionId);
    return match;
  });
}

const score = z.number().int().min(0).max(99).nullable();
const updateMatchSchema = z.object({
  name: z.string().trim().max(80).nullable().optional(),
  teamAName: z.string().trim().max(40).optional(),
  teamBName: z.string().trim().max(40).optional(),
  scoreA: score.optional(),
  scoreB: score.optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});

export async function updateMatchAction(matchId: string, input: z.input<typeof updateMatchSchema>) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const data = updateMatchSchema.parse(input);
    const sessionId = await sessionOfMatch(id.parse(matchId));
    await updateMatch(matchId, data, actor);
    revalidateSession(sessionId);
    return undefined;
  });
}

export async function startMatchAction(matchId: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const sessionId = await sessionOfMatch(id.parse(matchId));
    await startMatch(matchId, actor);
    revalidateSession(sessionId);
    return undefined;
  });
}

export async function endMatchAction(matchId: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const sessionId = await sessionOfMatch(id.parse(matchId));
    await endMatch(matchId, actor);
    revalidateSession(sessionId);
    return undefined;
  });
}

export async function reopenMatchAction(matchId: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const sessionId = await sessionOfMatch(id.parse(matchId));
    await reopenMatch(matchId, actor);
    revalidateSession(sessionId);
    return undefined;
  });
}

export async function deleteMatchAction(matchId: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const sessionId = await sessionOfMatch(id.parse(matchId));
    await deleteMatch(matchId, actor);
    revalidateSession(sessionId);
    return { sessionId };
  });
}

export async function assignMatchPlayerAction(matchId: string, registrationId: string, team: string, position: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const sessionId = await sessionOfMatch(id.parse(matchId));
    const mp = await assignMatchPlayer(
      matchId,
      id.parse(registrationId),
      matchTeamSchema.parse(team),
      positionSchema.parse(position),
      actor,
    );
    revalidateSession(sessionId);
    return mp;
  });
}

export async function updateMatchPlayerAction(
  matchPlayerId: string,
  input: { team?: string; position?: string },
) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const mp = await prisma.tryoutMatchPlayer.findUnique({
      where: { id: id.parse(matchPlayerId) },
      select: { match: { select: { sessionId: true } } },
    });
    if (!mp) throw new DomainError("Escalação não encontrada.");
    await updateMatchPlayer(
      matchPlayerId,
      {
        team: input.team === undefined ? undefined : matchTeamSchema.parse(input.team),
        position: input.position === undefined ? undefined : positionSchema.parse(input.position),
      },
      actor,
    );
    revalidateSession(mp.match.sessionId);
    return undefined;
  });
}

export async function removeMatchPlayerAction(matchPlayerId: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const mp = await prisma.tryoutMatchPlayer.findUnique({
      where: { id: id.parse(matchPlayerId) },
      select: { match: { select: { sessionId: true } } },
    });
    if (!mp) throw new DomainError("Escalação não encontrada.");
    await removeMatchPlayer(matchPlayerId, actor);
    revalidateSession(mp.match.sessionId);
    return undefined;
  });
}

export async function buildLineupsAction(matchId: string) {
  return actionResult(async () => {
    const actor = await requireAdmin();
    const sessionId = await sessionOfMatch(id.parse(matchId));
    const res = await buildMatchLineups(matchId, actor);
    revalidateSession(sessionId);
    return res;
  });
}
