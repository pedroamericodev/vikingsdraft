import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DomainError } from "@/lib/errors";
import { matchTeamSchema, type MatchTeam } from "@/domain/statuses";
import { positionSchema, type Position, type PositionSet } from "@/domain/positions";
import { buildLineups, DEFAULT_COMPOSITION, type LineupSlot } from "@/domain/lineup";
import { createRng, generateSeed } from "@/domain/rng";
import type { SuggestCandidate } from "@/domain/suggest";
import { logAudit } from "./audit";

export type MatchSummary = {
  id: string;
  sessionId: string;
  name: string | null;
  teamAName: string;
  teamBName: string;
  scoreA: number | null;
  scoreB: number | null;
  startedAt: Date | null;
  endedAt: Date | null;
  notes: string | null;
  createdAt: Date;
  playersCount: number;
};

export type LineupPlayer = {
  id: string;
  registrationId: string;
  team: MatchTeam;
  position: Position;
  nickname: string;
  name: string | null;
  positions: PositionSet;
};

export type MatchLineup = Omit<MatchSummary, "playersCount"> & { A: LineupPlayer[]; B: LineupPlayer[] };

function toPositionSet(r: {
  primaryPosition: string;
  secondaryPosition: string | null;
  tertiaryPosition: string | null;
}): PositionSet {
  return {
    primaryPosition: positionSchema.parse(r.primaryPosition),
    secondaryPosition: r.secondaryPosition ? positionSchema.parse(r.secondaryPosition) : null,
    tertiaryPosition: r.tertiaryPosition ? positionSchema.parse(r.tertiaryPosition) : null,
  };
}

export async function listSessionMatches(sessionId: string): Promise<MatchSummary[]> {
  const rows = await prisma.tryoutMatch.findMany({
    where: { sessionId },
    orderBy: [{ createdAt: "asc" }],
    include: { _count: { select: { players: true } } },
  });
  return rows.map((m) => ({
    id: m.id,
    sessionId: m.sessionId,
    name: m.name,
    teamAName: m.teamAName,
    teamBName: m.teamBName,
    scoreA: m.scoreA,
    scoreB: m.scoreB,
    startedAt: m.startedAt,
    endedAt: m.endedAt,
    notes: m.notes,
    createdAt: m.createdAt,
    playersCount: m._count.players,
  }));
}

export async function getMatchLineup(matchId: string): Promise<MatchLineup | null> {
  const m = await prisma.tryoutMatch.findUnique({
    where: { id: matchId },
    include: {
      players: {
        include: { registration: { include: { player: { select: { nickname: true, name: true } } } } },
      },
    },
  });
  if (!m) return null;
  const lineup: MatchLineup = {
    id: m.id,
    sessionId: m.sessionId,
    name: m.name,
    teamAName: m.teamAName,
    teamBName: m.teamBName,
    scoreA: m.scoreA,
    scoreB: m.scoreB,
    startedAt: m.startedAt,
    endedAt: m.endedAt,
    notes: m.notes,
    createdAt: m.createdAt,
    A: [],
    B: [],
  };
  for (const p of m.players) {
    const row: LineupPlayer = {
      id: p.id,
      registrationId: p.registrationId,
      team: matchTeamSchema.parse(p.team),
      position: positionSchema.parse(p.position),
      nickname: p.registration.player.nickname,
      name: p.registration.player.name,
      positions: toPositionSet(p.registration),
    };
    lineup[row.team].push(row);
  }
  return lineup;
}

export type CreateMatchInput = { name?: string | null; teamAName?: string | null; teamBName?: string | null };

export async function createMatch(sessionId: string, input: CreateMatchInput, actor: string) {
  const session = await prisma.tryoutSession.findUnique({
    where: { id: sessionId },
    select: { id: true, status: true, _count: { select: { matches: true } } },
  });
  if (!session) throw new DomainError("Sessão não encontrada.");
  if (session.status === "CANCELLED") throw new DomainError("Sessão cancelada não aceita partidas.");
  const match = await prisma.tryoutMatch.create({
    data: {
      sessionId,
      name: input.name?.trim() || `Partida ${session._count.matches + 1}`,
      teamAName: input.teamAName?.trim() || "Time A",
      teamBName: input.teamBName?.trim() || "Time B",
    },
    select: { id: true },
  });
  await logAudit(prisma, { action: "MATCH_CREATED", entity: "TryoutMatch", entityId: match.id, payload: { sessionId }, actor });
  return match;
}

export type UpdateMatchInput = {
  name?: string | null;
  teamAName?: string;
  teamBName?: string;
  scoreA?: number | null;
  scoreB?: number | null;
  notes?: string | null;
};

export async function updateMatch(matchId: string, input: UpdateMatchInput, actor: string) {
  const data: Prisma.TryoutMatchUpdateInput = {};
  if (input.name !== undefined) data.name = input.name?.trim() || null;
  if (input.teamAName !== undefined) data.teamAName = input.teamAName.trim() || "Time A";
  if (input.teamBName !== undefined) data.teamBName = input.teamBName.trim() || "Time B";
  if (input.scoreA !== undefined) data.scoreA = input.scoreA;
  if (input.scoreB !== undefined) data.scoreB = input.scoreB;
  if (input.notes !== undefined) data.notes = input.notes?.trim() || null;
  const match = await prisma.tryoutMatch.update({ where: { id: matchId }, data, select: { id: true } });
  await logAudit(prisma, { action: "MATCH_UPDATED", entity: "TryoutMatch", entityId: matchId, payload: data, actor });
  return match;
}

export async function startMatch(matchId: string, actor: string) {
  const m = await prisma.tryoutMatch.findUnique({ where: { id: matchId }, select: { startedAt: true, endedAt: true } });
  if (!m) throw new DomainError("Partida não encontrada.");
  if (m.endedAt) throw new DomainError("Partida já encerrada.");
  if (m.startedAt) return { id: matchId };
  await prisma.tryoutMatch.update({ where: { id: matchId }, data: { startedAt: new Date() } });
  await logAudit(prisma, { action: "MATCH_STARTED", entity: "TryoutMatch", entityId: matchId, actor });
  return { id: matchId };
}

export async function endMatch(matchId: string, actor: string) {
  const m = await prisma.tryoutMatch.findUnique({ where: { id: matchId }, select: { startedAt: true, endedAt: true } });
  if (!m) throw new DomainError("Partida não encontrada.");
  if (m.endedAt) return { id: matchId };
  const now = new Date();
  await prisma.tryoutMatch.update({
    where: { id: matchId },
    data: { endedAt: now, startedAt: m.startedAt ?? now },
  });
  await logAudit(prisma, { action: "MATCH_ENDED", entity: "TryoutMatch", entityId: matchId, actor });
  return { id: matchId };
}

/** Reabre para ajustes (escalação errada, placar). */
export async function reopenMatch(matchId: string, actor: string) {
  await prisma.tryoutMatch.update({ where: { id: matchId }, data: { endedAt: null } });
  await logAudit(prisma, { action: "MATCH_REOPENED", entity: "TryoutMatch", entityId: matchId, actor });
  return { id: matchId };
}

export async function deleteMatch(matchId: string, actor: string) {
  const m = await prisma.tryoutMatch.findUnique({
    where: { id: matchId },
    select: { id: true, sessionId: true, _count: { select: { evaluations: true } } },
  });
  if (!m) throw new DomainError("Partida não encontrada.");
  if (m._count.evaluations > 0) throw new DomainError("Partida tem avaliações vinculadas; não pode ser excluída.");
  await prisma.$transaction(async (tx) => {
    await tx.tryoutMatch.delete({ where: { id: matchId } });
    await logAudit(tx, {
      action: "MATCH_DELETED",
      entity: "TryoutMatch",
      entityId: matchId,
      payload: { sessionId: m.sessionId },
      actor,
    });
  });
}

/* ------------------------------------------------------------------ */
/* Escalação                                                           */
/* ------------------------------------------------------------------ */

async function requireOpenMatch(matchId: string) {
  const m = await prisma.tryoutMatch.findUnique({ where: { id: matchId }, select: { id: true, sessionId: true, endedAt: true } });
  if (!m) throw new DomainError("Partida não encontrada.");
  if (m.endedAt) throw new DomainError("Partida encerrada: reabra para alterar a escalação.");
  return m;
}

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

/**
 * Escala um PRESENTE da sessão na partida. `position` é a posição que vai
 * jogar, que pode diferir do cadastro.
 */
export async function assignMatchPlayer(
  matchId: string,
  registrationId: string,
  team: MatchTeam,
  position: Position,
  actor: string,
) {
  const match = await requireOpenMatch(matchId);
  const sp = await prisma.tryoutSessionPlayer.findUnique({
    where: { sessionId_registrationId: { sessionId: match.sessionId, registrationId } },
    select: { attendance: true },
  });
  if (!sp) throw new DomainError("Jogador não está convocado nesta sessão.");
  if (sp.attendance !== "PRESENT") throw new DomainError("Só jogador PRESENTE na sessão pode ser escalado.");

  try {
    return await prisma.$transaction(async (tx) => {
      const mp = await tx.tryoutMatchPlayer.create({
        data: { matchId, registrationId, team, position },
        select: { id: true },
      });
      await logAudit(tx, {
        action: "MATCH_PLAYER_ASSIGNED",
        entity: "TryoutMatch",
        entityId: matchId,
        payload: { registrationId, team, position },
        actor,
      });
      return mp;
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new DomainError("Jogador já está escalado nesta partida.");
    throw err;
  }
}

export async function updateMatchPlayer(
  matchPlayerId: string,
  input: { team?: MatchTeam; position?: Position },
  actor: string,
) {
  const mp = await prisma.tryoutMatchPlayer.findUnique({
    where: { id: matchPlayerId },
    select: { id: true, matchId: true, registrationId: true, team: true, position: true },
  });
  if (!mp) throw new DomainError("Escalação não encontrada.");
  await requireOpenMatch(mp.matchId);
  const data = { team: input.team ?? mp.team, position: input.position ?? mp.position };
  await prisma.$transaction(async (tx) => {
    await tx.tryoutMatchPlayer.update({ where: { id: mp.id }, data });
    await logAudit(tx, {
      action: "MATCH_PLAYER_UPDATED",
      entity: "TryoutMatch",
      entityId: mp.matchId,
      payload: { registrationId: mp.registrationId, from: { team: mp.team, position: mp.position }, to: data },
      actor,
    });
  });
  return { id: mp.id };
}

export async function removeMatchPlayer(matchPlayerId: string, actor: string) {
  const mp = await prisma.tryoutMatchPlayer.findUnique({
    where: { id: matchPlayerId },
    select: { id: true, matchId: true, registrationId: true },
  });
  if (!mp) throw new DomainError("Escalação não encontrada.");
  await requireOpenMatch(mp.matchId);
  await prisma.$transaction(async (tx) => {
    await tx.tryoutMatchPlayer.delete({ where: { id: mp.id } });
    await logAudit(tx, {
      action: "MATCH_PLAYER_REMOVED",
      entity: "TryoutMatch",
      entityId: mp.matchId,
      payload: { registrationId: mp.registrationId },
      actor,
    });
  });
}

/* ------------------------------------------------------------------ */
/* Sugestão / montagem                                                 */
/* ------------------------------------------------------------------ */

export type MatchCandidate = SuggestCandidate & { nickname: string; name: string | null };

/**
 * PRESENTES da sessão como candidatos: partidas e avaliações contam o evento
 * inteiro (a inscrição já é por evento), espera = calledAt da sessão,
 * excluded = já escalado nesta partida.
 */
export async function getMatchCandidates(sessionId: string, matchId: string | null): Promise<MatchCandidate[]> {
  const rows = await prisma.tryoutSessionPlayer.findMany({
    where: { sessionId, attendance: "PRESENT" },
    include: {
      registration: {
        include: {
          player: { select: { nickname: true, name: true } },
          matchPlayers: { select: { matchId: true } },
          _count: { select: { evaluations: { where: { deletedAt: null } } } },
        },
      },
    },
  });
  return rows
    .map((sp) => ({
      registrationId: sp.registrationId,
      nickname: sp.registration.player.nickname,
      name: sp.registration.player.name,
      positions: toPositionSet(sp.registration),
      matchesPlayed: sp.registration.matchPlayers.length,
      evaluationsCount: sp.registration._count.evaluations,
      waitingSince: sp.calledAt,
      excluded: matchId !== null && sp.registration.matchPlayers.some((m) => m.matchId === matchId),
    }))
    .sort((a, b) => a.nickname.localeCompare(b.nickname, "pt-BR", { sensitivity: "base" }));
}

/** Preenche uma partida vazia com a heurística de domínio. Seed fica no audit. */
export async function buildMatchLineups(
  matchId: string,
  actor: string,
  composition: readonly LineupSlot[] = DEFAULT_COMPOSITION,
) {
  const match = await requireOpenMatch(matchId);
  const existing = await prisma.tryoutMatchPlayer.count({ where: { matchId } });
  if (existing > 0) throw new DomainError("Partida já tem escalação. Esvazie antes de montar automaticamente.");
  const candidates = await getMatchCandidates(match.sessionId, matchId);
  if (candidates.length === 0) throw new DomainError("Nenhum jogador presente na sessão.");
  const seed = generateSeed();
  const lineups = buildLineups(composition, candidates, createRng(seed));
  const data = (["A", "B"] as const).flatMap((team) =>
    lineups[team].map((a) => ({ matchId, registrationId: a.registrationId, team, position: a.position })),
  );
  await prisma.$transaction(async (tx) => {
    await tx.tryoutMatchPlayer.createMany({ data });
    await logAudit(tx, {
      action: "MATCH_LINEUPS_BUILT",
      entity: "TryoutMatch",
      entityId: matchId,
      payload: { seed, composition, lineups },
      actor,
    });
  });
  return { A: lineups.A.length, B: lineups.B.length };
}
