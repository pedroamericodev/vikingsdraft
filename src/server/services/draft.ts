import "server-only";
import { Prisma } from "@prisma/client";
import { prisma, type Db, type Tx } from "@/lib/prisma";
import { DomainError } from "@/lib/errors";
import { createRng, generateSeed } from "@/domain/rng";
import { positionSchema, type Position, type PositionSet } from "@/domain/positions";
import {
  draftModeSchema,
  draftStatusSchema,
  type DraftMode,
  type DraftStatus,
  type DraftEventType,
  type InvalidationReason,
} from "@/domain/statuses";
import {
  assignTeamPositions,
  buildPool,
  compositionSchema,
  compositionTotal,
  countByPrimary,
  drawOrder,
  nextTurn,
  missingPositions,
  parseComposition,
  pickBalanced,
  pickRandom,
  POOL_STATUSES,
  type Composition,
  type PoolEntry,
  type TurnState,
} from "@/domain/draft";
import { logAudit } from "./audit";
import { changeRegistrationStatus } from "./registration-status";

/* ------------------------------------------------------------------ */
/* Tipos públicos                                                      */
/* ------------------------------------------------------------------ */

export type DraftSummary = {
  id: string;
  publicId: string;
  name: string;
  status: DraftStatus;
  mode: DraftMode;
  targetPerTeam: number | null;
  teamCount: number;
  confirmedPicks: number;
  slots: number | null;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
};

export type BoardPlayer = {
  pickId: string;
  registrationId: string;
  playerId: string;
  nickname: string;
  name: string | null;
  positions: PositionSet;
  round: number;
  pickNumber: number;
  /** Posição em que o balanceamento encaixou o jogador (null em RANDOM). */
  assignedPosition: Position | null;
  confirmedAt: Date | null;
};

export type BoardTeam = {
  id: string;
  publicId: string;
  name: string;
  shortName: string | null;
  captain: string | null;
  draftOrder: number | null;
  confirmedCount: number;
  players: BoardPlayer[];
};

export type BoardPick = BoardPlayer & {
  teamId: string;
  teamName: string;
  status: "PENDING" | "CONFIRMED";
  drawnAt: Date;
  seed: string | null;
};

export type BoardEvent = {
  id: string;
  type: DraftEventType | string;
  payload: unknown;
  actor: string | null;
  createdAt: Date;
};

export type PoolPlayer = PoolEntry & { nickname: string; name: string | null };

export type DraftBoard = {
  draft: {
    id: string;
    publicId: string;
    eventId: string;
    eventName: string;
    name: string;
    status: DraftStatus;
    mode: DraftMode;
    targetPerTeam: number | null;
    composition: Composition;
    round: number;
    currentTeamIndex: number;
    startedAt: Date | null;
    finishedAt: Date | null;
    createdAt: Date;
  };
  /** Ordenados por draftOrder (sem ordem ficam no fim, por criação). */
  teams: BoardTeam[];
  currentTeam: BoardTeam | null;
  nextTeam: BoardTeam | null;
  pendingPick: BoardPick | null;
  lastConfirmedPick: BoardPick | null;
  pool: { total: number; byPosition: Record<Position, number>; entries: PoolPlayer[] };
  /** Times × alvo por time; null quando não há alvo. */
  slots: number | null;
  events: BoardEvent[];
};

export type DraftResultPlayer = {
  pickNumber: number;
  round: number;
  registrationId: string;
  assignedPosition: Position | null;
  player: {
    id: string;
    publicId: string;
    nickname: string;
    name: string | null;
    discord: string | null;
    eaId: string | null;
    platform: string | null;
  };
  positions: PositionSet;
};

export type DraftResult = {
  draft: {
    id: string;
    publicId: string;
    name: string;
    status: DraftStatus;
    mode: DraftMode;
    eventId: string;
    eventName: string;
    startedAt: Date | null;
    finishedAt: Date | null;
  };
  teams: Array<{
    id: string;
    publicId: string;
    name: string;
    shortName: string | null;
    captain: string | null;
    draftOrder: number | null;
    players: DraftResultPlayer[];
  }>;
};

export type DraftSettingsInput = {
  name?: string;
  mode?: DraftMode;
  targetPerTeam?: number | null;
  composition?: Composition | null;
};

export type TeamInput = { name: string; shortName?: string | null; captain?: string | null };

const RANDOM_TEAM_NAMES = [
  "Drakkar",
  "Valhalla",
  "Berserkers",
  "Ravens",
  "Wolves",
  "Mjolnir",
  "Odin",
  "Thor",
  "Fenrir",
  "Asgard",
  "Valkyries",
  "Einherjar",
] as const;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const ACTIVE_PICK_STATUSES = ["PENDING", "CONFIRMED"] as const;

function activeKey(draftId: string, registrationId: string) {
  return `${draftId}:${registrationId}`;
}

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

async function addEvent(tx: Db, draftId: string, type: DraftEventType, payload: unknown, actor: string | null) {
  return tx.draftEvent.create({
    data: { draftId, type, payload: JSON.stringify(payload ?? {}), actor },
  });
}

async function getDraftOrThrow(db: Db, draftId: string) {
  const draft = await db.draft.findUnique({ where: { id: draftId } });
  if (!draft) throw new DomainError("Draft não encontrado.");
  return draft;
}

function assertStatus(draft: { status: string }, allowed: readonly DraftStatus[], what: string) {
  if (!(allowed as readonly string[]).includes(draft.status)) {
    throw new DomainError(`${what} só é permitido com o draft em ${allowed.join("/")}.`);
  }
}

/** Times na ordem de condução (draftOrder asc; sem ordem por último). */
async function orderedTeams(db: Db, draftId: string) {
  const teams = await db.draftTeam.findMany({ where: { draftId } });
  return teams.sort((a, b) => {
    if (a.draftOrder == null && b.draftOrder == null) return a.createdAt.getTime() - b.createdAt.getTime();
    if (a.draftOrder == null) return 1;
    if (b.draftOrder == null) return -1;
    return a.draftOrder - b.draftOrder;
  });
}

/** Pool = inscrições ativas do evento sem pick ativo neste draft. Nunca lê Evaluation. */
async function loadPool(db: Db, draftId: string, eventId: string): Promise<PoolPlayer[]> {
  const [eligible, active] = await Promise.all([
    db.tryoutRegistration.findMany({
      where: { eventId, status: { in: [...POOL_STATUSES] } },
      select: {
        id: true,
        primaryPosition: true,
        secondaryPosition: true,
        tertiaryPosition: true,
        player: { select: { nickname: true, name: true } },
      },
    }),
    db.draftPick.findMany({
      where: { draftId, status: { in: [...ACTIVE_PICK_STATUSES] } },
      select: { registrationId: true },
    }),
  ]);
  const entries: PoolPlayer[] = eligible.map((r) => ({
    registrationId: r.id,
    ...toPositionSet(r),
    nickname: r.player.nickname,
    name: r.player.name,
  }));
  return buildPool(
    entries,
    active.map((p) => p.registrationId),
  );
}

/**
 * SETUP ↔ READY conforme pré-condições: ≥2 times, todos com ordem sorteada,
 * pool ≥ 1. Só mexe quando o draft ainda não começou.
 */
async function recomputeReadiness(tx: Db, draftId: string) {
  const draft = await getDraftOrThrow(tx, draftId);
  if (draft.status !== "SETUP" && draft.status !== "READY") return draft.status;
  const teams = await tx.draftTeam.findMany({ where: { draftId }, select: { draftOrder: true } });
  const pool = await loadPool(tx, draftId, draft.eventId);
  const ready = teams.length >= 2 && teams.every((t) => t.draftOrder != null) && pool.length >= 1;
  const status: DraftStatus = ready ? "READY" : "SETUP";
  if (status !== draft.status) await tx.draft.update({ where: { id: draftId }, data: { status } });
  return status;
}

function isKnownError(err: unknown, code: string): err is Prisma.PrismaClientKnownRequestError {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;
}

/**
 * Sob concorrência o SQLite recusa a segunda escrita (busy/write conflict) e
 * o pool do Prisma pode estourar o tempo de espera. Ambos viram erro de
 * domínio legível: o operador simplesmente tenta de novo.
 */
function isConcurrencyError(err: unknown): boolean {
  if (isKnownError(err, "P2034") || isKnownError(err, "P2024")) return true;
  const msg = err instanceof Error ? err.message : "";
  return /database is locked|SQLITE_BUSY|write conflict|deadlock/i.test(msg);
}

const CONCURRENCY_MESSAGE = "Outra operação do draft está em andamento. Tente novamente.";

/* ------------------------------------------------------------------ */
/* Listagem / criação / configuração                                   */
/* ------------------------------------------------------------------ */

export async function listDrafts(eventId: string): Promise<DraftSummary[]> {
  const rows = await prisma.draft.findMany({
    where: { eventId },
    orderBy: [{ createdAt: "desc" }],
    include: {
      _count: { select: { teams: true } },
      picks: { where: { status: "CONFIRMED" }, select: { id: true } },
    },
  });
  return rows.map((d) => ({
    id: d.id,
    publicId: d.publicId,
    name: d.name,
    status: draftStatusSchema.parse(d.status),
    mode: draftModeSchema.parse(d.mode),
    targetPerTeam: d.targetPerTeam,
    teamCount: d._count.teams,
    confirmedPicks: d.picks.length,
    slots: d.targetPerTeam ? d.targetPerTeam * d._count.teams : null,
    createdAt: d.createdAt,
    startedAt: d.startedAt,
    finishedAt: d.finishedAt,
  }));
}

export async function getDraftCapacity(eventId: string) {
  const registrations = await prisma.tryoutRegistration.findMany({
    where: { eventId, status: { in: [...POOL_STATUSES] } },
    select: { player: { select: { nickname: true } } },
  });
  const registeredPlayers = registrations.filter(({ player }) => !player.nickname.startsWith("BOT ")).length;
  return { registeredPlayers, fullTeams: Math.floor(registeredPlayers / 11), remainingPlayers: registeredPlayers % 11 };
}

export async function deleteDraft(draftId: string, actor: string) {
  return prisma.$transaction(async (tx) => {
    const draft = await getDraftOrThrow(tx, draftId);
    const temporaryBots = await tx.player.findMany({
      where: { notes: `TEMP_DRAFT_BOT:${draftId}` },
      select: { id: true },
    });
    await tx.draft.delete({ where: { id: draftId } });
    if (temporaryBots.length > 0) {
      await tx.player.deleteMany({ where: { id: { in: temporaryBots.map((bot) => bot.id) } } });
    }
    await logAudit(tx, {
      action: "DRAFT_DELETED",
      entity: "Draft",
      entityId: draftId,
      payload: { name: draft.name, status: draft.status, eventId: draft.eventId },
      actor,
    });
    return { eventId: draft.eventId };
  });
}

export async function createDraft(
  input: { eventId: string; name: string; mode: DraftMode; targetPerTeam?: number | null; composition?: Composition | null },
  actor: string,
) {
  const name = input.name.trim();
  if (name.length < 2) throw new DomainError("Nome do draft muito curto.");
  const composition = input.composition ?? parseComposition(null);
  return prisma.$transaction(async (tx) => {
    const draft = await tx.draft.create({
      data: {
        eventId: input.eventId,
        name,
        mode: input.mode,
        targetPerTeam: input.targetPerTeam ?? null,
        composition: JSON.stringify(compositionSchema.parse(composition)),
      },
    });
    await addEvent(tx, draft.id, "DRAFT_CREATED", { name, mode: input.mode, targetPerTeam: input.targetPerTeam ?? null }, actor);
    await logAudit(tx, { action: "DRAFT_CREATED", entity: "Draft", entityId: draft.id, payload: { name }, actor });
    return draft;
  });
}

export async function updateDraftSettings(draftId: string, input: DraftSettingsInput, actor: string) {
  return prisma.$transaction(async (tx) => {
    const draft = await getDraftOrThrow(tx, draftId);
    assertStatus(draft, ["SETUP", "READY"], "Alterar configuração");
    const data: Prisma.DraftUpdateInput = {};
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (name.length < 2) throw new DomainError("Nome do draft muito curto.");
      data.name = name;
    }
    if (input.mode !== undefined) data.mode = input.mode;
    if (input.targetPerTeam !== undefined) data.targetPerTeam = input.targetPerTeam;
    if (input.composition !== undefined) {
      data.composition = input.composition ? JSON.stringify(compositionSchema.parse(input.composition)) : null;
    }
    const updated = await tx.draft.update({ where: { id: draftId }, data });
    await logAudit(tx, { action: "DRAFT_SETTINGS_UPDATED", entity: "Draft", entityId: draftId, payload: input, actor });
    await recomputeReadiness(tx, draftId);
    return updated;
  });
}

export async function addTeam(draftId: string, input: TeamInput, actor: string) {
  const name = input.name.trim();
  if (!name) throw new DomainError("Nome do time é obrigatório.");
  return prisma.$transaction(async (tx) => {
    const draft = await getDraftOrThrow(tx, draftId);
    assertStatus(draft, ["SETUP", "READY"], "Adicionar time");
    const team = await tx.draftTeam.create({
      data: {
        draftId,
        name,
        shortName: input.shortName?.trim() || null,
        captain: input.captain?.trim() || null,
      },
    });
    // Time novo invalida a ordem sorteada: todos voltam a "sem ordem".
    await tx.draftTeam.updateMany({ where: { draftId }, data: { draftOrder: null } });
    await logAudit(tx, { action: "DRAFT_TEAM_ADDED", entity: "DraftTeam", entityId: team.id, payload: { draftId, name }, actor });
    await recomputeReadiness(tx, draftId);
    return team;
  });
}

export async function updateTeam(teamId: string, input: TeamInput, actor: string) {
  const name = input.name.trim();
  if (!name) throw new DomainError("Nome do time é obrigatório.");
  return prisma.$transaction(async (tx) => {
    const team = await tx.draftTeam.findUnique({ where: { id: teamId }, include: { draft: true } });
    if (!team) throw new DomainError("Time não encontrado.");
    assertStatus(team.draft, ["SETUP", "READY"], "Editar time");
    const updated = await tx.draftTeam.update({
      where: { id: teamId },
      data: { name, shortName: input.shortName?.trim() || null, captain: input.captain?.trim() || null },
    });
    await logAudit(tx, { action: "DRAFT_TEAM_UPDATED", entity: "DraftTeam", entityId: teamId, payload: input, actor });
    return updated;
  });
}

export async function removeTeam(teamId: string, actor: string) {
  return prisma.$transaction(async (tx) => {
    const team = await tx.draftTeam.findUnique({ where: { id: teamId }, include: { draft: true } });
    if (!team) throw new DomainError("Time não encontrado.");
    assertStatus(team.draft, ["SETUP", "READY"], "Remover time");
    await tx.draftTeam.delete({ where: { id: teamId } });
    await tx.draftTeam.updateMany({ where: { draftId: team.draftId }, data: { draftOrder: null } });
    await logAudit(tx, { action: "DRAFT_TEAM_REMOVED", entity: "DraftTeam", entityId: teamId, payload: { name: team.name }, actor });
    await recomputeReadiness(tx, team.draftId);
    return team.draftId;
  });
}

export async function drawTeamOrder(draftId: string, actor: string) {
  return prisma.$transaction(async (tx) => {
    const draft = await getDraftOrThrow(tx, draftId);
    assertStatus(draft, ["SETUP", "READY"], "Sortear ordem");
    const teams = await tx.draftTeam.findMany({ where: { draftId }, orderBy: [{ createdAt: "asc" }] });
    if (teams.length < 2) throw new DomainError("São necessários pelo menos 2 times.");
    const seed = generateSeed();
    const ordered = drawOrder(teams, createRng(seed));
    for (let i = 0; i < ordered.length; i++) {
      await tx.draftTeam.update({ where: { id: ordered[i].id }, data: { draftOrder: i + 1 } });
    }
    await addEvent(
      tx,
      draftId,
      "ORDER_DRAWN",
      {
        seed,
        input: teams.map((t) => t.id),
        result: ordered.map((t) => t.id),
        names: ordered.map((t) => t.name),
      },
      actor,
    );
    await logAudit(tx, { action: "DRAFT_ORDER_DRAWN", entity: "Draft", entityId: draftId, payload: { seed }, actor });
    await tx.draft.update({ where: { id: draftId }, data: { currentTeamIndex: 0, round: 1 } });
    const status = await recomputeReadiness(tx, draftId);
    return { seed, order: ordered.map((t) => t.id), status };
  });
}

export async function autoDrawTeams(draftId: string, teamCount: number, actor: string) {
  if (!Number.isInteger(teamCount) || teamCount < 2 || teamCount > 12) {
    throw new DomainError("A quantidade de times deve estar entre 2 e 12.");
  }

  return prisma.$transaction(async (tx) => {
    const draft = await getDraftOrThrow(tx, draftId);
    assertStatus(draft, ["SETUP", "READY"], "Sortear times automaticamente");
    if (draft.mode !== "BALANCED") throw new DomainError("O sorteio automático exige o modo balanceado por posição.");

    const [existingTeams, existingPicks] = await Promise.all([
      tx.draftTeam.count({ where: { draftId } }),
      tx.draftPick.count({ where: { draftId } }),
    ]);
    if (existingTeams > 0 || existingPicks > 0) {
      throw new DomainError("O sorteio automático só pode ser usado antes de cadastrar times ou realizar picks.");
    }

    const composition = parseComposition(draft.composition);
    const target = compositionTotal(composition);
    if (target !== 11) throw new DomainError(`A formação precisa ter 11 vagas; atualmente tem ${target}.`);

    const seed = generateSeed();
    const rng = createRng(seed);
    const names = rng.shuffle([...RANDOM_TEAM_NAMES]);
    const teams = [];
    for (let i = 0; i < teamCount; i++) {
      const name = names[i] ?? `Time ${String(i + 1).padStart(2, "0")}`;
      teams.push(
        await tx.draftTeam.create({
          data: { draftId, name, shortName: name.slice(0, 3).toUpperCase(), draftOrder: i + 1 },
        }),
      );
    }

    let pool = await loadPool(tx, draftId, draft.eventId);
    const poolSnapshot = pool.map((player) => player.registrationId);
    const assigned = new Map(teams.map((team) => [team.id, [] as Position[]]));
    const assignments: Array<{
      teamId: string;
      registrationId: string;
      assignedPosition: Position;
      round: number;
      pickNumber: number;
      bot: boolean;
      outOfPosition: boolean;
    }> = [];
    const now = new Date();
    let pickNumber = 0;
    let outOfPosition = 0;

    for (let round = 1; round <= target; round++) {
      for (const team of teams) {
        const teamPositions = assigned.get(team.id)!;
        const missing = missingPositions(composition, teamPositions);
        const nextPosition = missing[0];
        if (!nextPosition) continue;

        if (pool.length === 0) {
          throw new DomainError(
            `Não há jogadores suficientes para ${teamCount} times de ${target}. Reduza a quantidade de times.`,
          );
        }

        const balanced = pickBalanced(pool, teamPositions, composition, rng);
        const registrationId = balanced.result.registrationId;
        const assignedPosition = balanced.fallback ? nextPosition : balanced.assignedPosition;
        const outsideRegisteredPositions = balanced.fallback;
        if (outsideRegisteredPositions) outOfPosition++;
        pool = pool.filter((player) => player.registrationId !== registrationId);

        pickNumber++;
        await tx.draftPick.create({
          data: {
            draftId,
            teamId: team.id,
            registrationId,
            round,
            pickNumber,
            status: "CONFIRMED",
            activeKey: activeKey(draftId, registrationId),
            seed,
            confirmedAt: now,
          },
        });
        teamPositions.push(assignedPosition);
        assignments.push({
          teamId: team.id,
          registrationId,
          assignedPosition,
          round,
          pickNumber,
          bot: false,
          outOfPosition: outsideRegisteredPositions,
        });
      }
    }

    await tx.draft.update({
      where: { id: draftId },
      data: { status: "PAUSED", targetPerTeam: target, startedAt: now, round: target + 1, currentTeamIndex: 0 },
    });
    await addEvent(tx, draftId, "DRAFT_STARTED", { startedAt: now, automated: true }, actor);
    await addEvent(
      tx,
      draftId,
      "TEAMS_AUTO_DRAWN",
      {
        seed,
        composition,
        poolSnapshot,
        teams: teams.map((team) => ({ id: team.id, name: team.name, draftOrder: team.draftOrder })),
        assignments,
        bots: 0,
        outOfPosition,
      },
      actor,
    );
    await addEvent(tx, draftId, "DRAFT_PAUSED", { automated: true }, actor);
    await logAudit(tx, {
      action: "DRAFT_TEAMS_AUTO_DRAWN",
      entity: "Draft",
      entityId: draftId,
      payload: { seed, teamCount, target, bots: 0, outOfPosition },
      actor,
    });
    return { teamCount, picks: assignments.length, bots: 0, outOfPosition };
  }, { maxWait: 10_000, timeout: 60_000 });
}

/* ------------------------------------------------------------------ */
/* Ciclo de vida                                                       */
/* ------------------------------------------------------------------ */

export async function startDraft(draftId: string, actor: string) {
  return prisma.$transaction(async (tx) => {
    const status = await recomputeReadiness(tx, draftId);
    if (status !== "READY") {
      throw new DomainError("Draft não está pronto: precisa de 2+ times, ordem sorteada e pool com jogadores.");
    }
    const startedAt = new Date();
    await tx.draft.update({ where: { id: draftId }, data: { status: "LIVE", startedAt, round: 1, currentTeamIndex: 0 } });
    await addEvent(tx, draftId, "DRAFT_STARTED", { startedAt }, actor);
    await logAudit(tx, { action: "DRAFT_STARTED", entity: "Draft", entityId: draftId, actor });
  });
}

export async function pauseDraft(draftId: string, actor: string) {
  return prisma.$transaction(async (tx) => {
    const draft = await getDraftOrThrow(tx, draftId);
    assertStatus(draft, ["LIVE"], "Pausar");
    await tx.draft.update({ where: { id: draftId }, data: { status: "PAUSED" } });
    await addEvent(tx, draftId, "DRAFT_PAUSED", {}, actor);
    await logAudit(tx, { action: "DRAFT_PAUSED", entity: "Draft", entityId: draftId, actor });
  });
}

export async function resumeDraft(draftId: string, actor: string) {
  return prisma.$transaction(async (tx) => {
    const draft = await getDraftOrThrow(tx, draftId);
    assertStatus(draft, ["PAUSED"], "Retomar");
    await tx.draft.update({ where: { id: draftId }, data: { status: "LIVE" } });
    await addEvent(tx, draftId, "DRAFT_RESUMED", {}, actor);
    await logAudit(tx, { action: "DRAFT_RESUMED", entity: "Draft", entityId: draftId, actor });
  });
}

export async function finishDraft(draftId: string, actor: string) {
  return prisma.$transaction(async (tx) => {
    const draft = await getDraftOrThrow(tx, draftId);
    assertStatus(draft, ["LIVE", "PAUSED"], "Finalizar");
    const pending = await tx.draftPick.count({ where: { draftId, status: "PENDING" } });
    if (pending > 0) throw new DomainError("Confirme ou invalide o sorteio atual antes de finalizar.");
    const teams = await orderedTeams(tx, draftId);
    const picks = await tx.draftPick.findMany({
      where: { draftId, status: "CONFIRMED" },
      select: { teamId: true, registrationId: true },
    });
    const summary = teams.map((t) => ({
      teamId: t.id,
      name: t.name,
      draftOrder: t.draftOrder,
      registrationIds: picks.filter((p) => p.teamId === t.id).map((p) => p.registrationId),
    }));
    const finishedAt = new Date();
    await tx.draft.update({ where: { id: draftId }, data: { status: "FINISHED", finishedAt } });
    await addEvent(tx, draftId, "DRAFT_FINISHED", { finishedAt, teams: summary }, actor);
    await logAudit(tx, {
      action: "DRAFT_FINISHED",
      entity: "Draft",
      entityId: draftId,
      payload: { teams: summary.map((s) => ({ teamId: s.teamId, count: s.registrationIds.length })) },
      actor,
    });
  });
}

/* ------------------------------------------------------------------ */
/* Sorteio                                                             */
/* ------------------------------------------------------------------ */

async function teamAssignedPositions(tx: Db, teamId: string, composition: Composition): Promise<Position[]> {
  const confirmed = await tx.draftPick.findMany({
    where: { teamId, status: "CONFIRMED" },
    orderBy: [{ pickNumber: "asc" }],
    select: { registration: { select: { primaryPosition: true, secondaryPosition: true, tertiaryPosition: true } } },
  });
  return assignTeamPositions(
    confirmed.map((p) => toPositionSet(p.registration)),
    composition,
  );
}

async function runDrawPick(tx: Tx, draftId: string, requestId: string, actor: string) {
  const existing = await tx.draftPick.findUnique({ where: { requestId } });
  if (existing) return existing;

  const draft = await getDraftOrThrow(tx, draftId);
  assertStatus(draft, ["LIVE"], "Sortear");

  const pending = await tx.draftPick.findFirst({ where: { draftId, status: "PENDING" }, select: { id: true } });
  if (pending) throw new DomainError("Confirme ou invalide o sorteio atual.");

  const teams = await orderedTeams(tx, draftId);
  let turn: TurnState = { round: draft.round, currentTeamIndex: draft.currentTeamIndex };
  let turnMoved = false;

  if (draft.targetPerTeam) {
    const target = draft.targetPerTeam;
    const counts = await Promise.all(
      teams.map((t) => tx.draftPick.count({ where: { teamId: t.id, status: "CONFIRMED" } })),
    );
    if (counts.every((c) => c >= target)) {
      throw new DomainError(`Todos os times atingiram o alvo de ${target} jogadores. Finalize o draft.`);
    }
    // O turno só anda na confirmação; se o time atual está cheio (ex.: vaga
    // aberta em outro time por remoção), pula para o próximo com vaga.
    if (counts[turn.currentTeamIndex] >= target) {
      turn = nextTurn(turn, teams.length, (i) => counts[i] >= target);
      turnMoved = true;
    }
  }

  const team = teams[turn.currentTeamIndex];
  if (!team) throw new DomainError("Time atual inválido. Verifique a ordem dos times.");

  const pool = await loadPool(tx, draftId, draft.eventId);
  if (pool.length === 0) throw new DomainError("Pool vazio: não há jogadores inscritos restantes.");

  const seed = generateSeed();
  const rng = createRng(seed);
  const mode = draftModeSchema.parse(draft.mode);
  let candidateSet: string[];
  let result: PoolPlayer;
  let balanced: { assignedPosition: Position; level: number | null; missing: Position[]; fallback: boolean } | null = null;

  if (mode === "BALANCED") {
    const composition = parseComposition(draft.composition);
    const teamPositions = await teamAssignedPositions(tx, team.id, composition);
    const res = pickBalanced(pool, teamPositions, composition, rng);
    candidateSet = res.candidateSet;
    result = res.result;
    balanced = { assignedPosition: res.assignedPosition, level: res.level, missing: res.missing, fallback: res.fallback };
  } else {
    const res = pickRandom(pool, rng);
    candidateSet = res.candidateSet;
    result = res.result;
  }

  // Guarda otimista: se outra transação mexeu no draft entre a leitura e
  // aqui, o UPDATE não casa e este sorteio é descartado. Junto com o unique
  // de activeKey, garante um único PENDING mesmo sob concorrência.
  const guard = await tx.draft.updateMany({
    where: { id: draftId, status: "LIVE", updatedAt: draft.updatedAt },
    data: { updatedAt: new Date(), ...(turnMoved ? turn : {}) },
  });
  if (guard.count !== 1) throw new DomainError(CONCURRENCY_MESSAGE);

  const last = await tx.draftPick.aggregate({ where: { draftId }, _max: { pickNumber: true } });
  const pickNumber = (last._max.pickNumber ?? 0) + 1;

  const pick = await tx.draftPick.create({
    data: {
      draftId,
      teamId: team.id,
      registrationId: result.registrationId,
      round: turn.round,
      pickNumber,
      status: "PENDING",
      activeKey: activeKey(draftId, result.registrationId),
      requestId,
      seed,
    },
  });

  await addEvent(
    tx,
    draftId,
    "PLAYER_DRAWN",
    {
      seed,
      mode,
      pickId: pick.id,
      requestId,
      poolSnapshot: pool.map((p) => p.registrationId),
      candidateSet,
      result: result.registrationId,
      nickname: result.nickname,
      teamId: team.id,
      teamName: team.name,
      round: turn.round,
      pickNumber,
      ...(turnMoved ? { turnSkippedFullTeam: true } : {}),
      ...(balanced ? { balanced } : {}),
    },
    actor,
  );
  await logAudit(tx, {
    action: "DRAFT_PLAYER_DRAWN",
    entity: "DraftPick",
    entityId: pick.id,
    payload: { draftId, seed, registrationId: result.registrationId, teamId: team.id, pickNumber },
    actor,
  });
  return pick;
}

/**
 * Sorteia o próximo jogador para o time atual. Idempotente por requestId
 * (duplo clique devolve o mesmo pick). Roda em transação interativa.
 */
export async function drawPick(draftId: string, requestId: string, actor: string) {
  if (!requestId || requestId.length < 8) throw new DomainError("requestId inválido.");
  const fast = await prisma.draftPick.findUnique({ where: { requestId } });
  if (fast) return fast;
  try {
    return await prisma.$transaction((tx) => runDrawPick(tx, draftId, requestId, actor), { maxWait: 5000, timeout: 15000 });
  } catch (err) {
    if (isKnownError(err, "P2002")) {
      // Corrida no requestId: o outro clique venceu, devolve o pick dele.
      const same = await prisma.draftPick.findUnique({ where: { requestId } });
      if (same) return same;
      throw new DomainError("Jogador já sorteado neste draft.");
    }
    if (isConcurrencyError(err)) throw new DomainError(CONCURRENCY_MESSAGE);
    throw err;
  }
}

export async function confirmPick(pickId: string, actor: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      const pick = await tx.draftPick.findUnique({ where: { id: pickId }, include: { draft: true } });
      if (!pick) throw new DomainError("Sorteio não encontrado.");
      if (pick.status !== "PENDING") throw new DomainError("Este sorteio já foi confirmado ou invalidado.");
      assertStatus(pick.draft, ["LIVE", "PAUSED"], "Confirmar");

      const confirmedAt = new Date();
      // Condiciona ao status lido: duas confirmações concorrentes não passam as duas.
      const updated = await tx.draftPick.updateMany({
        where: { id: pickId, status: "PENDING" },
        data: { status: "CONFIRMED", confirmedAt },
      });
      if (updated.count !== 1) throw new DomainError(CONCURRENCY_MESSAGE);

      const teams = await orderedTeams(tx, pick.draftId);
      const counts = await Promise.all(
        teams.map((t) => tx.draftPick.count({ where: { teamId: t.id, status: "CONFIRMED" } })),
      );
      const target = pick.draft.targetPerTeam;
      const turn = nextTurn(
        { round: pick.draft.round, currentTeamIndex: pick.draft.currentTeamIndex },
        teams.length,
        (i) => target != null && counts[i] >= target,
      );
      await tx.draft.update({ where: { id: pick.draftId }, data: turn });

      let assignedPosition: Position | null = null;
      if (pick.draft.mode === "BALANCED") {
        const positions = await teamAssignedPositions(tx, pick.teamId, parseComposition(pick.draft.composition));
        assignedPosition = positions[positions.length - 1] ?? null;
      }
      await addEvent(
        tx,
        pick.draftId,
        "PLAYER_ASSIGNED",
        {
          pickId,
          registrationId: pick.registrationId,
          teamId: pick.teamId,
          round: pick.round,
          pickNumber: pick.pickNumber,
          assignedPosition,
          next: turn,
        },
        actor,
      );
      await logAudit(tx, {
        action: "DRAFT_PLAYER_ASSIGNED",
        entity: "DraftPick",
        entityId: pickId,
        payload: { draftId: pick.draftId, registrationId: pick.registrationId, teamId: pick.teamId },
        actor,
      });
      return { pickId, draftId: pick.draftId, turn };
    });
  } catch (err) {
    if (isConcurrencyError(err)) throw new DomainError(CONCURRENCY_MESSAGE);
    throw err;
  }
}

export type InvalidateInput = {
  reason: InvalidationReason;
  note?: string | null;
  /** Marca a inscrição como ABSENT/WITHDRAWN (sai do pool deste e de qualquer draft). */
  removeFromPool?: boolean;
};

/**
 * Invalida um sorteio PENDING. O time NÃO avança (sorteia de novo) e o
 * jogador volta ao pool, a menos que o operador peça para removê-lo do
 * processo — aí o status da inscrição muda pelo caminho oficial.
 */
export async function invalidatePick(pickId: string, input: InvalidateInput, actor: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      const pick = await tx.draftPick.findUnique({ where: { id: pickId }, include: { draft: true } });
      if (!pick) throw new DomainError("Sorteio não encontrado.");
      if (pick.status !== "PENDING") throw new DomainError("Só um sorteio pendente pode ser invalidado.");
      assertStatus(pick.draft, ["LIVE", "PAUSED"], "Invalidar");

      const invalidatedAt = new Date();
      const updated = await tx.draftPick.updateMany({
        where: { id: pickId, status: "PENDING" },
        data: {
          status: "INVALIDATED",
          activeKey: null,
          invalidReason: input.reason,
          invalidNote: input.note?.trim() || null,
          invalidatedAt,
        },
      });
      if (updated.count !== 1) throw new DomainError(CONCURRENCY_MESSAGE);

      let registrationStatus: string | null = null;
      if (input.removeFromPool) {
        const newStatus = input.reason === "DESISTIU" ? "WITHDRAWN" : "ABSENT";
        const updated = await changeRegistrationStatus(
          { registrationId: pick.registrationId, newStatus, reason: `Draft: ${input.reason}`, actor },
          tx,
        );
        registrationStatus = updated.status;
      }

      await addEvent(
        tx,
        pick.draftId,
        "DRAW_INVALIDATED",
        {
          pickId,
          registrationId: pick.registrationId,
          teamId: pick.teamId,
          pickNumber: pick.pickNumber,
          reason: input.reason,
          note: input.note?.trim() || null,
          removedFromPool: Boolean(input.removeFromPool),
          registrationStatus,
        },
        actor,
      );
      await logAudit(tx, {
        action: "DRAFT_DRAW_INVALIDATED",
        entity: "DraftPick",
        entityId: pickId,
        payload: { draftId: pick.draftId, reason: input.reason, removedFromPool: Boolean(input.removeFromPool) },
        actor,
      });
      return { pickId, draftId: pick.draftId, registrationStatus };
    });
  } catch (err) {
    if (isConcurrencyError(err)) throw new DomainError(CONCURRENCY_MESSAGE);
    throw err;
  }
}

/**
 * Remove um jogador já confirmado do time. O pick vira INVALIDATED e o
 * jogador volta ao pool; o time fica com uma vaga a menos e sorteia
 * normalmente na próxima vez que for a sua vez (não reordena nada).
 */
export async function removeConfirmedPick(
  pickId: string,
  input: { reason: InvalidationReason; note?: string | null },
  actor: string,
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const pick = await tx.draftPick.findUnique({ where: { id: pickId }, include: { draft: true } });
      if (!pick) throw new DomainError("Pick não encontrado.");
      if (pick.status !== "CONFIRMED") throw new DomainError("Só um jogador confirmado pode ser removido do time.");
      assertStatus(pick.draft, ["LIVE", "PAUSED"], "Remover jogador");

      const updated = await tx.draftPick.updateMany({
        where: { id: pickId, status: "CONFIRMED" },
        data: {
          status: "INVALIDATED",
          activeKey: null,
          invalidReason: input.reason,
          invalidNote: input.note?.trim() || null,
          invalidatedAt: new Date(),
        },
      });
      if (updated.count !== 1) throw new DomainError(CONCURRENCY_MESSAGE);
      await addEvent(
        tx,
        pick.draftId,
        "PLAYER_REMOVED",
        {
          pickId,
          registrationId: pick.registrationId,
          teamId: pick.teamId,
          pickNumber: pick.pickNumber,
          reason: input.reason,
          note: input.note?.trim() || null,
        },
        actor,
      );
      await logAudit(tx, {
        action: "DRAFT_PLAYER_REMOVED",
        entity: "DraftPick",
        entityId: pickId,
        payload: { draftId: pick.draftId, teamId: pick.teamId, registrationId: pick.registrationId, reason: input.reason },
        actor,
      });
      return { pickId, draftId: pick.draftId };
    });
  } catch (err) {
    if (isConcurrencyError(err)) throw new DomainError(CONCURRENCY_MESSAGE);
    throw err;
  }
}

/* ------------------------------------------------------------------ */
/* Leitura                                                             */
/* ------------------------------------------------------------------ */

const pickInclude = {
  registration: {
    select: {
      id: true,
      primaryPosition: true,
      secondaryPosition: true,
      tertiaryPosition: true,
      player: { select: { id: true, nickname: true, name: true } },
    },
  },
} satisfies Prisma.DraftPickInclude;

type PickRow = Prisma.DraftPickGetPayload<{ include: typeof pickInclude }>;

function toBoardPlayer(p: PickRow, assignedPosition: Position | null): BoardPlayer {
  return {
    pickId: p.id,
    registrationId: p.registrationId,
    playerId: p.registration.player.id,
    nickname: p.registration.player.nickname,
    name: p.registration.player.name,
    positions: toPositionSet(p.registration),
    round: p.round,
    pickNumber: p.pickNumber,
    assignedPosition,
    confirmedAt: p.confirmedAt,
  };
}

async function buildBoard(draftId: string, opts: { includeEvents: boolean }): Promise<DraftBoard | null> {
  const draft = await prisma.draft.findUnique({
    where: { id: draftId },
    include: {
      event: { select: { name: true } },
      teams: true,
      picks: { include: pickInclude, orderBy: [{ pickNumber: "asc" }] },
      events: opts.includeEvents ? { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } : false,
    },
  });
  if (!draft) return null;

  const mode = draftModeSchema.parse(draft.mode);
  const composition = parseComposition(draft.composition);
  const teamsSorted = [...draft.teams].sort((a, b) => {
    if (a.draftOrder == null && b.draftOrder == null) return a.createdAt.getTime() - b.createdAt.getTime();
    if (a.draftOrder == null) return 1;
    if (b.draftOrder == null) return -1;
    return a.draftOrder - b.draftOrder;
  });
  const teamName = new Map(draft.teams.map((t) => [t.id, t.name]));

  const teams: BoardTeam[] = teamsSorted.map((t) => {
    const confirmed = draft.picks.filter((p) => p.teamId === t.id && p.status === "CONFIRMED");
    const assigned =
      mode === "BALANCED"
        ? assignTeamPositions(
            confirmed.map((p) => toPositionSet(p.registration)),
            composition,
          )
        : [];
    return {
      id: t.id,
      publicId: t.publicId,
      name: t.name,
      shortName: t.shortName,
      captain: t.captain,
      draftOrder: t.draftOrder,
      confirmedCount: confirmed.length,
      players: confirmed.map((p, i) => toBoardPlayer(p, mode === "BALANCED" ? (assigned[i] ?? null) : null)),
    };
  });

  const toBoardPick = (p: PickRow): BoardPick => {
    const team = teams.find((t) => t.id === p.teamId);
    const fromTeam = team?.players.find((pl) => pl.pickId === p.id);
    return {
      ...(fromTeam ?? toBoardPlayer(p, null)),
      teamId: p.teamId,
      teamName: teamName.get(p.teamId) ?? "",
      status: p.status === "PENDING" ? "PENDING" : "CONFIRMED",
      drawnAt: p.drawnAt,
      seed: p.seed,
    };
  };

  const pendingRow = draft.picks.find((p) => p.status === "PENDING") ?? null;
  const confirmedRows = draft.picks.filter((p) => p.status === "CONFIRMED");
  const lastConfirmedRow = confirmedRows.length ? confirmedRows[confirmedRows.length - 1] : null;

  const pool = await loadPool(prisma, draft.id, draft.eventId);

  const currentTeam = teams[draft.currentTeamIndex] ?? null;
  const nextTeam =
    teams.length > 0
      ? (teams[
          nextTurn({ round: draft.round, currentTeamIndex: draft.currentTeamIndex }, teams.length, (i) =>
            draft.targetPerTeam != null ? teams[i].confirmedCount >= draft.targetPerTeam : false,
          ).currentTeamIndex
        ] ?? null)
      : null;

  return {
    draft: {
      id: draft.id,
      publicId: draft.publicId,
      eventId: draft.eventId,
      eventName: draft.event.name,
      name: draft.name,
      status: draftStatusSchema.parse(draft.status),
      mode,
      targetPerTeam: draft.targetPerTeam,
      composition,
      round: draft.round,
      currentTeamIndex: draft.currentTeamIndex,
      startedAt: draft.startedAt,
      finishedAt: draft.finishedAt,
      createdAt: draft.createdAt,
    },
    teams,
    currentTeam,
    nextTeam,
    pendingPick: pendingRow ? toBoardPick(pendingRow) : null,
    lastConfirmedPick: lastConfirmedRow ? toBoardPick(lastConfirmedRow) : null,
    pool: { total: pool.length, byPosition: countByPrimary(pool), entries: pool },
    slots: draft.targetPerTeam ? draft.targetPerTeam * teams.length : null,
    events: opts.includeEvents
      ? (draft.events ?? []).map((e) => ({
          id: e.id,
          type: e.type,
          payload: safeJson(e.payload),
          actor: e.actor,
          createdAt: e.createdAt,
        }))
      : [],
  };
}

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

/** Estado completo para o painel de condução (inclui trilha de eventos). */
export async function getDraftBoard(draftId: string): Promise<DraftBoard | null> {
  return buildBoard(draftId, { includeEvents: true });
}

/** Estado para a tela pública (sem trilha). */
export async function getDraftBoardByPublicId(publicId: string): Promise<DraftBoard | null> {
  const draft = await prisma.draft.findUnique({ where: { publicId }, select: { id: true } });
  if (!draft) return null;
  return buildBoard(draft.id, { includeEvents: false });
}

/** Draft LIVE/PAUSED mais recente; senão o FINISHED mais recente; senão null. */
export async function findLiveDraftPublicId(): Promise<string | null> {
  const live = await prisma.draft.findFirst({
    where: { status: { in: ["LIVE", "PAUSED"] } },
    orderBy: [{ startedAt: "desc" }, { updatedAt: "desc" }],
    select: { publicId: true },
  });
  if (live) return live.publicId;
  const finished = await prisma.draft.findFirst({
    where: { status: "FINISHED" },
    orderBy: [{ finishedAt: "desc" }],
    select: { publicId: true },
  });
  return finished?.publicId ?? null;
}

/** Times com jogadores confirmados — consumido pelo export/integração. */
export async function getDraftResult(draftId: string): Promise<DraftResult | null> {
  const draft = await prisma.draft.findUnique({
    where: { id: draftId },
    include: {
      event: { select: { name: true } },
      teams: true,
      picks: {
        where: { status: "CONFIRMED" },
        orderBy: [{ pickNumber: "asc" }],
        include: {
          registration: {
            select: {
              id: true,
              primaryPosition: true,
              secondaryPosition: true,
              tertiaryPosition: true,
              player: {
                select: { id: true, publicId: true, nickname: true, name: true, discord: true, eaId: true, platform: true },
              },
            },
          },
        },
      },
    },
  });
  if (!draft) return null;
  const mode = draftModeSchema.parse(draft.mode);
  const composition = parseComposition(draft.composition);
  const teamsSorted = [...draft.teams].sort((a, b) => (a.draftOrder ?? 999) - (b.draftOrder ?? 999));
  return {
    draft: {
      id: draft.id,
      publicId: draft.publicId,
      name: draft.name,
      status: draftStatusSchema.parse(draft.status),
      mode,
      eventId: draft.eventId,
      eventName: draft.event.name,
      startedAt: draft.startedAt,
      finishedAt: draft.finishedAt,
    },
    teams: teamsSorted.map((t) => {
      const picks = draft.picks.filter((p) => p.teamId === t.id);
      const assigned =
        mode === "BALANCED"
          ? assignTeamPositions(
              picks.map((p) => toPositionSet(p.registration)),
              composition,
            )
          : [];
      return {
        id: t.id,
        publicId: t.publicId,
        name: t.name,
        shortName: t.shortName,
        captain: t.captain,
        draftOrder: t.draftOrder,
        players: picks.map((p, i) => ({
          pickNumber: p.pickNumber,
          round: p.round,
          registrationId: p.registrationId,
          assignedPosition: mode === "BALANCED" ? (assigned[i] ?? null) : null,
          player: p.registration.player,
          positions: toPositionSet(p.registration),
        })),
      };
    }),
  };
}
