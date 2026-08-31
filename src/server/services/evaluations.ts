import { prisma } from "@/lib/prisma";
import { DomainError } from "@/lib/errors";
import { isPosition, type Position } from "@/domain/positions";
import { canTransition, registrationStatusSchema, type RegistrationStatus } from "@/domain/statuses";
import {
  parseCriteria,
  summarizeEvaluations,
  type CriteriaScores,
  type EvaluationInput,
  type EvaluationPatch,
  type EvaluationSummary,
} from "@/domain/evaluation";
import { logAudit } from "./audit";
import { advanceRegistrationStatus, changeRegistrationStatus } from "./registration-status";

/** Status em que a primeira avaliação avança automaticamente para EVALUATED. */
const AUTO_EVALUATED_FROM: readonly RegistrationStatus[] = ["REGISTERED", "CONFIRMED", "TRYOUT_PENDING", "TRYOUT_ACTIVE"];

const playerSelect = { id: true, nickname: true, name: true } as const;

const registrationSelect = {
  id: true,
  eventId: true,
  status: true,
  primaryPosition: true,
  secondaryPosition: true,
  tertiaryPosition: true,
  player: { select: playerSelect },
} as const;

export type EvaluationRow = {
  id: string;
  registrationId: string;
  sessionId: string | null;
  sessionName: string | null;
  matchId: string | null;
  matchName: string | null;
  positionPlayed: Position | null;
  criteria: CriteriaScores;
  overall: number;
  comment: string | null;
  evaluator: string | null;
  isSecond: boolean;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  player: { id: string; nickname: string; name: string | null };
  registration: {
    id: string;
    eventId: string;
    status: RegistrationStatus;
    primaryPosition: Position;
    secondaryPosition: Position | null;
    tertiaryPosition: Position | null;
  };
};

const rowInclude = {
  session: { select: { id: true, name: true } },
  match: { select: { id: true, name: true } },
  registration: { select: registrationSelect },
} as const;

type RawRow = {
  id: string;
  registrationId: string;
  sessionId: string | null;
  matchId: string | null;
  positionPlayed: string | null;
  criteria: string;
  overall: number;
  comment: string | null;
  evaluator: string | null;
  isSecond: boolean;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  session: { id: string; name: string } | null;
  match: { id: string; name: string | null } | null;
  registration: {
    id: string;
    eventId: string;
    status: string;
    primaryPosition: string;
    secondaryPosition: string | null;
    tertiaryPosition: string | null;
    player: { id: string; nickname: string; name: string | null };
  };
};

function asPosition(v: string | null): Position | null {
  return isPosition(v) ? v : null;
}

function toRow(e: RawRow): EvaluationRow {
  const r = e.registration;
  return {
    id: e.id,
    registrationId: e.registrationId,
    sessionId: e.sessionId,
    sessionName: e.session?.name ?? null,
    matchId: e.matchId,
    matchName: e.match?.name ?? null,
    positionPlayed: asPosition(e.positionPlayed),
    criteria: parseCriteria(e.criteria),
    overall: e.overall,
    comment: e.comment,
    evaluator: e.evaluator,
    isSecond: e.isSecond,
    createdAt: e.createdAt,
    updatedAt: e.updatedAt,
    deletedAt: e.deletedAt,
    player: r.player,
    registration: {
      id: r.id,
      eventId: r.eventId,
      status: registrationStatusSchema.parse(r.status),
      primaryPosition: asPosition(r.primaryPosition) ?? "MID",
      secondaryPosition: asPosition(r.secondaryPosition),
      tertiaryPosition: asPosition(r.tertiaryPosition),
    },
  };
}

/* ------------------------------------------------------------------ */
/* Leitura                                                             */
/* ------------------------------------------------------------------ */

export type EvaluationFilters = { sessionId?: string | null; position?: Position | null; q?: string | null };

export async function listEvaluations(eventId: string, filters: EvaluationFilters = {}): Promise<EvaluationRow[]> {
  const rows = await prisma.evaluation.findMany({
    where: {
      deletedAt: null,
      registration: { eventId },
      ...(filters.sessionId ? { sessionId: filters.sessionId } : {}),
      ...(filters.position ? { positionPlayed: filters.position } : {}),
      ...(filters.q
        ? {
            registration: {
              eventId,
              player: {
                OR: [{ nickname: { contains: filters.q } }, { name: { contains: filters.q } }],
              },
            },
          }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }],
    include: rowInclude,
  });
  return rows.map(toRow);
}

export async function getEvaluation(id: string): Promise<EvaluationRow | null> {
  const row = await prisma.evaluation.findUnique({ where: { id }, include: rowInclude });
  return row ? toRow(row) : null;
}

/** Histórico vivo de uma inscrição, da mais antiga para a mais recente. */
export async function listRegistrationEvaluations(registrationId: string): Promise<EvaluationRow[]> {
  const rows = await prisma.evaluation.findMany({
    where: { registrationId, deletedAt: null },
    orderBy: [{ createdAt: "asc" }],
    include: rowInclude,
  });
  return rows.map(toRow);
}

export type SessionOption = {
  id: string;
  name: string;
  date: Date;
  matches: { id: string; name: string | null; teamAName: string; teamBName: string }[];
};

export async function listSessionsWithMatches(eventId: string): Promise<SessionOption[]> {
  return prisma.tryoutSession.findMany({
    where: { eventId, status: { not: "CANCELLED" } },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      name: true,
      date: true,
      matches: {
        orderBy: [{ createdAt: "asc" }],
        select: { id: true, name: true, teamAName: true, teamBName: true },
      },
    },
  });
}

export type RegistrationOption = {
  id: string;
  nickname: string;
  name: string | null;
  status: RegistrationStatus;
  primaryPosition: Position;
  secondaryPosition: Position | null;
  tertiaryPosition: Position | null;
};

/** Inscrições do evento para o seletor de jogador (todas; a UI filtra por nickname). */
export async function listRegistrationOptions(eventId: string): Promise<RegistrationOption[]> {
  const rows = await prisma.tryoutRegistration.findMany({
    where: { eventId },
    orderBy: [{ player: { nickname: "asc" } }],
    select: registrationSelect,
  });
  return rows.map((r) => ({
    id: r.id,
    nickname: r.player.nickname,
    name: r.player.name,
    status: registrationStatusSchema.parse(r.status),
    primaryPosition: asPosition(r.primaryPosition) ?? "MID",
    secondaryPosition: asPosition(r.secondaryPosition),
    tertiaryPosition: asPosition(r.tertiaryPosition),
  }));
}

export type EvaluationFormContext = {
  registration: RegistrationOption & { eventId: string };
  summary: EvaluationSummary;
  history: EvaluationRow[];
  sessions: SessionOption[];
  /** Posição sugerida: a do TryoutMatchPlayer (se matchId) ou a primária. */
  defaultPosition: Position;
  /** Sessão da partida informada, quando existir. */
  matchSessionId: string | null;
};

export async function getEvaluationFormContext(
  eventId: string,
  registrationId: string,
  opts: { matchId?: string | null } = {},
): Promise<EvaluationFormContext | null> {
  const reg = await prisma.tryoutRegistration.findUnique({
    where: { id: registrationId },
    select: registrationSelect,
  });
  if (!reg || reg.eventId !== eventId) return null;

  const [history, sessions, matchPlayer] = await Promise.all([
    listRegistrationEvaluations(registrationId),
    listSessionsWithMatches(eventId),
    opts.matchId
      ? prisma.tryoutMatchPlayer.findUnique({
          where: { matchId_registrationId: { matchId: opts.matchId, registrationId } },
          select: { position: true, match: { select: { sessionId: true } } },
        })
      : Promise.resolve(null),
  ]);

  const primary = asPosition(reg.primaryPosition) ?? "MID";
  return {
    registration: {
      id: reg.id,
      eventId: reg.eventId,
      nickname: reg.player.nickname,
      name: reg.player.name,
      status: registrationStatusSchema.parse(reg.status),
      primaryPosition: primary,
      secondaryPosition: asPosition(reg.secondaryPosition),
      tertiaryPosition: asPosition(reg.tertiaryPosition),
    },
    summary: summarizeEvaluations(history),
    history,
    sessions,
    defaultPosition: asPosition(matchPlayer?.position ?? null) ?? primary,
    matchSessionId: matchPlayer?.match.sessionId ?? null,
  };
}

/* ------------------------------------------------------------------ */
/* Escrita                                                             */
/* ------------------------------------------------------------------ */

/**
 * Cria uma avaliação NOVA (nunca sobrescreve). Efeito de status:
 * - primeira avaliação avança REGISTERED..TRYOUT_ACTIVE → EVALUATED;
 * - SECOND_EVALUATION + isSecond → EVALUATED (decisão continua humana).
 * Nunca rebaixa status legado, reserva ou outros status decididos manualmente.
 */
export async function createEvaluation(input: EvaluationInput, actor: string) {
  const reg = await prisma.tryoutRegistration.findUnique({
    where: { id: input.registrationId },
    select: { id: true, eventId: true, status: true },
  });
  if (!reg) throw new DomainError("Inscrição não encontrada.");

  let sessionId = input.sessionId ?? null;
  const matchId = input.matchId ?? null;
  if (matchId) {
    const match = await prisma.tryoutMatch.findUnique({
      where: { id: matchId },
      select: { id: true, sessionId: true, session: { select: { eventId: true } } },
    });
    if (!match || match.session.eventId !== reg.eventId) throw new DomainError("Partida não pertence a este evento.");
    if (sessionId && sessionId !== match.sessionId) throw new DomainError("Partida não pertence à sessão informada.");
    sessionId = match.sessionId;
  }
  if (sessionId) {
    const session = await prisma.tryoutSession.findUnique({ where: { id: sessionId }, select: { eventId: true } });
    if (!session || session.eventId !== reg.eventId) throw new DomainError("Sessão não pertence a este evento.");
  }
  if (Object.keys(input.criteria).length === 0) throw new DomainError("Preencha ao menos um critério.");

  const status = registrationStatusSchema.parse(reg.status);
  const isSecond = input.isSecond ?? status === "SECOND_EVALUATION";

  return prisma.$transaction(async (tx) => {
    const created = await tx.evaluation.create({
      data: {
        registrationId: reg.id,
        sessionId,
        matchId,
        positionPlayed: input.positionPlayed ?? null,
        criteria: JSON.stringify(input.criteria),
        overall: input.overall,
        comment: input.comment || null,
        evaluator: input.evaluator || actor,
        isSecond,
      },
    });
    await logAudit(tx, {
      action: "EVALUATION_CREATED",
      entity: "Evaluation",
      entityId: created.id,
      payload: {
        registrationId: reg.id,
        sessionId,
        matchId,
        positionPlayed: created.positionPlayed,
        overall: created.overall,
        isSecond,
      },
      actor,
    });

    if (status === "SECOND_EVALUATION" && isSecond) {
      await changeRegistrationStatus(
        { registrationId: reg.id, newStatus: "EVALUATED", actor, reason: "2ª avaliação registrada" },
        tx,
      );
    } else if (canTransition(status, "EVALUATED")) {
      await advanceRegistrationStatus(reg.id, "EVALUATED", AUTO_EVALUATED_FROM, actor, tx, "Primeira avaliação");
    }
    return created;
  });
}

export async function updateEvaluation(id: string, patch: EvaluationPatch, actor: string) {
  const current = await prisma.evaluation.findUnique({ where: { id } });
  if (!current || current.deletedAt) throw new DomainError("Avaliação não encontrada.");
  if (patch.criteria && Object.keys(patch.criteria).length === 0) throw new DomainError("Preencha ao menos um critério.");

  return prisma.$transaction(async (tx) => {
    const updated = await tx.evaluation.update({
      where: { id },
      data: {
        ...(patch.criteria ? { criteria: JSON.stringify(patch.criteria) } : {}),
        ...(patch.overall !== undefined ? { overall: patch.overall } : {}),
        ...(patch.comment !== undefined ? { comment: patch.comment || null } : {}),
        ...(patch.positionPlayed !== undefined ? { positionPlayed: patch.positionPlayed } : {}),
      },
    });
    await logAudit(tx, {
      action: "EVALUATION_UPDATED",
      entity: "Evaluation",
      entityId: id,
      payload: {
        previous: {
          criteria: parseCriteria(current.criteria),
          overall: current.overall,
          comment: current.comment,
          positionPlayed: current.positionPlayed,
        },
        next: {
          criteria: parseCriteria(updated.criteria),
          overall: updated.overall,
          comment: updated.comment,
          positionPlayed: updated.positionPlayed,
        },
      },
      actor,
    });
    return updated;
  });
}

/** Soft delete: sai das médias/listas, mas o registro e o histórico ficam. */
export async function deleteEvaluation(id: string, reason: string, actor: string) {
  const current = await prisma.evaluation.findUnique({ where: { id }, select: { id: true, deletedAt: true, registrationId: true } });
  if (!current) throw new DomainError("Avaliação não encontrada.");
  if (current.deletedAt) throw new DomainError("Avaliação já excluída.");
  if (!reason.trim()) throw new DomainError("Informe o motivo da exclusão.");

  return prisma.$transaction(async (tx) => {
    const updated = await tx.evaluation.update({ where: { id }, data: { deletedAt: new Date() } });
    await logAudit(tx, {
      action: "EVALUATION_DELETED",
      entity: "Evaluation",
      entityId: id,
      payload: { registrationId: current.registrationId, reason: reason.trim() },
      actor,
    });
    return updated;
  });
}
