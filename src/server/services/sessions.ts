import "server-only";
import { prisma } from "@/lib/prisma";
import { DomainError } from "@/lib/errors";
import {
  INACTIVE_REGISTRATION_STATUSES,
  SESSION_STATUS_LABELS,
  attendanceSchema,
  registrationStatusSchema,
  sessionStatusSchema,
  type Attendance,
  type RegistrationStatus,
  type SessionStatus,
} from "@/domain/statuses";
import { positionSchema, type Position, type PositionSet } from "@/domain/positions";
import { logAudit } from "./audit";
import { advanceRegistrationStatus, changeRegistrationStatus } from "./registration-status";

export const SESSION_TRANSITIONS: Record<SessionStatus, readonly SessionStatus[]> = {
  PLANNED: ["CHECK_IN", "RUNNING", "CANCELLED"],
  CHECK_IN: ["RUNNING", "FINISHED", "CANCELLED"],
  RUNNING: ["FINISHED", "CANCELLED"],
  FINISHED: ["RUNNING"],
  CANCELLED: ["PLANNED"],
};

export type SessionCounts = {
  called: number;
  present: number;
  absent: number;
  pending: number;
  matches: number;
};

export type SessionRow = {
  id: string;
  eventId: string;
  name: string;
  date: Date;
  startTime: string | null;
  status: SessionStatus;
  notes: string | null;
} & SessionCounts;

const sessionSelect = {
  id: true,
  eventId: true,
  name: true,
  date: true,
  startTime: true,
  status: true,
  notes: true,
  players: { select: { attendance: true } },
  _count: { select: { matches: true } },
} as const;

type SessionRecord = {
  id: string;
  eventId: string;
  name: string;
  date: Date;
  startTime: string | null;
  status: string;
  notes: string | null;
  players: { attendance: string }[];
  _count: { matches: number };
};

function toRow(s: SessionRecord): SessionRow {
  const counts: SessionCounts = { called: s.players.length, present: 0, absent: 0, pending: 0, matches: s._count.matches };
  for (const p of s.players) {
    if (p.attendance === "PRESENT") counts.present++;
    else if (p.attendance === "ABSENT") counts.absent++;
    else counts.pending++;
  }
  return {
    id: s.id,
    eventId: s.eventId,
    name: s.name,
    date: s.date,
    startTime: s.startTime,
    status: sessionStatusSchema.parse(s.status),
    notes: s.notes,
    ...counts,
  };
}

export async function listSessionsWithCounts(eventId: string): Promise<SessionRow[]> {
  const rows = await prisma.tryoutSession.findMany({
    where: { eventId },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    select: sessionSelect,
  });
  return rows.map(toRow);
}

export async function getSessionSummary(sessionId: string): Promise<SessionRow | null> {
  const s = await prisma.tryoutSession.findUnique({ where: { id: sessionId }, select: sessionSelect });
  return s ? toRow(s) : null;
}

export type CreateSessionInput = {
  name: string;
  date: Date;
  startTime?: string | null;
  notes?: string | null;
};

export async function createSession(eventId: string, input: CreateSessionInput, actor: string) {
  const name = input.name.trim();
  if (!name) throw new DomainError("Nome da sessão é obrigatório.");
  return prisma.$transaction(async (tx) => {
    const registrations = await tx.tryoutRegistration.findMany({
      where: { eventId, status: { notIn: [...INACTIVE_REGISTRATION_STATUSES] } },
      select: { id: true },
    });
    const session = await tx.tryoutSession.create({
      data: {
        eventId,
        name,
        date: input.date,
        startTime: input.startTime?.trim() || null,
        notes: input.notes?.trim() || null,
        players: {
          createMany: {
            data: registrations.map((registration) => ({ registrationId: registration.id })),
          },
        },
      },
      select: { id: true },
    });
    await logAudit(tx, {
      action: "SESSION_CREATED",
      entity: "TryoutSession",
      entityId: session.id,
      payload: { participantsCreated: registrations.length },
      actor,
    });
    return session;
  });
}

export async function setSessionStatus(sessionId: string, status: SessionStatus, actor: string) {
  const session = await prisma.tryoutSession.findUnique({ where: { id: sessionId }, select: { id: true, status: true } });
  if (!session) throw new DomainError("Sessão não encontrada.");
  const from = sessionStatusSchema.parse(session.status);
  if (from === status) return session;
  if (!SESSION_TRANSITIONS[from].includes(status)) {
    throw new DomainError(
      `Transição inválida: ${SESSION_STATUS_LABELS[from]} → ${SESSION_STATUS_LABELS[status]}.`,
      "INVALID_TRANSITION",
    );
  }
  const updated = await prisma.tryoutSession.update({
    where: { id: sessionId },
    data: { status },
    select: { id: true, status: true },
  });
  await logAudit(prisma, {
    action: "SESSION_STATUS_CHANGED",
    entity: "TryoutSession",
    entityId: sessionId,
    payload: { from, to: status },
    actor,
  });
  return updated;
}

/* ------------------------------------------------------------------ */
/* Participantes / presença                                             */
/* ------------------------------------------------------------------ */

export type SessionPlayerRow = {
  id: string;
  registrationId: string;
  attendance: Attendance;
  calledAt: Date;
  checkedAt: Date | null;
  nickname: string;
  name: string | null;
  discord: string | null;
  positions: PositionSet;
  status: RegistrationStatus;
  /** Partidas desta sessão em que o jogador está escalado. */
  matchesInSession: number;
};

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

export async function getSessionPlayers(sessionId: string): Promise<SessionPlayerRow[]> {
  const rows = await prisma.tryoutSessionPlayer.findMany({
    where: { sessionId },
    include: {
      registration: {
        include: {
          player: { select: { nickname: true, name: true, discord: true } },
          matchPlayers: { where: { match: { sessionId } }, select: { id: true } },
        },
      },
    },
  });
  return rows
    .map((sp) => ({
      id: sp.id,
      registrationId: sp.registrationId,
      attendance: attendanceSchema.parse(sp.attendance),
      calledAt: sp.calledAt,
      checkedAt: sp.checkedAt,
      nickname: sp.registration.player.nickname,
      name: sp.registration.player.name,
      discord: sp.registration.player.discord,
      positions: toPositionSet(sp.registration),
      status: registrationStatusSchema.parse(sp.registration.status),
      matchesInSession: sp.registration.matchPlayers.length,
    }))
    .sort((a, b) => a.nickname.localeCompare(b.nickname, "pt-BR", { sensitivity: "base" }));
}

export type CallableRegistration = {
  id: string;
  nickname: string;
  name: string | null;
  discord: string | null;
  positions: PositionSet;
  status: RegistrationStatus;
  registeredAt: Date;
};

/**
 * Compatibilidade temporária para a interface de convocação legada.
 * Participantes agora são criados junto da sessão, portanto não há jogadores
 * disponíveis para convocação manual.
 */
export async function listCallableRegistrations(
  eventId: string,
  sessionId: string,
  filter: { q?: string | null; position?: Position | null } = {},
): Promise<CallableRegistration[]> {
  void eventId;
  void sessionId;
  void filter;
  return [];
}

/**
 * Compatibilidade temporária para a interface de convocação legada.
 * Participantes da sessão não são removidos: a operação correta é registrar
 * presença ou ausência, preservando o histórico da sessão.
 */
export async function removeFromSession(sessionId: string, registrationId: string, actor: string) {
  void sessionId;
  void registrationId;
  void actor;
  throw new DomainError("Participantes são incluídos automaticamente ao criar a sessão. Registre presença ou ausência em vez de removê-los.");
}

/**
 * Presença na sessão. PRESENT avança a inscrição para TRYOUT_ACTIVE (sem
 * rebaixar quem já passou). ABSENT aqui é só desta sessão: não mexe no
 * status da inscrição — para isso existe markAbsentFromProcess.
 */
export async function setAttendance(sessionId: string, registrationId: string, attendance: Attendance, actor: string) {
  return prisma.$transaction(async (tx) => {
    const sp = await tx.tryoutSessionPlayer.findUnique({
      where: { sessionId_registrationId: { sessionId, registrationId } },
      select: { id: true, attendance: true },
    });
    if (!sp) throw new DomainError("Jogador não participa desta sessão.");
    const updated = await tx.tryoutSessionPlayer.update({
      where: { id: sp.id },
      data: { attendance, checkedAt: attendance === "PENDING" ? null : new Date() },
      select: { id: true, attendance: true, checkedAt: true },
    });
    if (attendance === "PRESENT") {
      await advanceRegistrationStatus(
        registrationId,
        "TRYOUT_ACTIVE",
        ["REGISTERED", "CONFIRMED", "TRYOUT_PENDING"],
        actor,
        tx,
        "Check-in na sessão",
      );
    }
    await logAudit(tx, {
      action: "ATTENDANCE_SET",
      entity: "TryoutSessionPlayer",
      entityId: sp.id,
      payload: { sessionId, registrationId, from: sp.attendance, to: attendance },
      actor,
    });
    return updated;
  });
}

/** Ausente da sessão E fora do processo (status ABSENT na inscrição). */
export async function markAbsentFromProcess(sessionId: string, registrationId: string, actor: string) {
  return prisma.$transaction(async (tx) => {
    const sp = await tx.tryoutSessionPlayer.findUnique({
      where: { sessionId_registrationId: { sessionId, registrationId } },
      select: { id: true, attendance: true, session: { select: { name: true } } },
    });
    if (!sp) throw new DomainError("Jogador não participa desta sessão.");
    if (sp.attendance !== "ABSENT") {
      await tx.tryoutSessionPlayer.update({
        where: { id: sp.id },
        data: { attendance: "ABSENT", checkedAt: new Date() },
      });
      await logAudit(tx, {
        action: "ATTENDANCE_SET",
        entity: "TryoutSessionPlayer",
        entityId: sp.id,
        payload: { sessionId, registrationId, from: sp.attendance, to: "ABSENT" },
        actor,
      });
    }
    return changeRegistrationStatus(
      { registrationId, newStatus: "ABSENT", reason: `Ausente do processo (sessão ${sp.session.name})`, actor },
      tx,
    );
  });
}
