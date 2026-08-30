import { prisma } from "@/lib/prisma";
import { POSITIONS, type Position, type PositionSet } from "@/domain/positions";
import {
  INACTIVE_REGISTRATION_STATUSES,
  REGISTRATION_STATUSES,
  registrationStatusSchema,
  sessionStatusSchema,
  type RegistrationStatus,
  type SessionStatus,
} from "@/domain/statuses";

export type DashboardStats = {
  total: number;
  byStatus: Record<RegistrationStatus, number>;
  /** REGISTERED + CONFIRMED + TRYOUT_PENDING. */
  pending: number;
  /** Fora do processo (cortado/ausente/desistiu). */
  inactive: number;
  /** Inscrições com pelo menos uma avaliação viva. */
  evaluated: number;
};

function isActive(status: string): boolean {
  return !(INACTIVE_REGISTRATION_STATUSES as readonly string[]).includes(status);
}

export async function getDashboardStats(eventId: string): Promise<DashboardStats> {
  const [groups, evaluated] = await Promise.all([
    prisma.tryoutRegistration.groupBy({ by: ["status"], where: { eventId }, _count: { _all: true } }),
    prisma.tryoutRegistration.count({ where: { eventId, evaluations: { some: { deletedAt: null } } } }),
  ]);

  const byStatus = Object.fromEntries(REGISTRATION_STATUSES.map((s) => [s, 0])) as Record<RegistrationStatus, number>;
  let total = 0;
  for (const g of groups) {
    const parsed = registrationStatusSchema.safeParse(g.status);
    if (!parsed.success) continue;
    byStatus[parsed.data] = g._count._all;
    total += g._count._all;
  }

  return {
    total,
    byStatus,
    pending: byStatus.REGISTERED + byStatus.CONFIRMED + byStatus.TRYOUT_PENDING,
    inactive: INACTIVE_REGISTRATION_STATUSES.reduce((acc, s) => acc + byStatus[s], 0),
    evaluated,
  };
}

export type PositionStats = {
  position: Position;
  registered: number;
  evaluated: number;
  /** Ativos ainda sem avaliação. */
  pending: number;
  eligible: number;
};

/** Contagens por posição primária, na ordem fixa de POSITIONS. */
export async function getPositionStats(eventId: string): Promise<PositionStats[]> {
  const rows = await prisma.tryoutRegistration.findMany({
    where: { eventId },
    select: {
      primaryPosition: true,
      status: true,
      _count: { select: { evaluations: { where: { deletedAt: null } } } },
    },
  });

  const map = new Map<Position, PositionStats>(
    POSITIONS.map((p) => [p, { position: p, registered: 0, evaluated: 0, pending: 0, eligible: 0 }]),
  );
  for (const r of rows) {
    const stat = map.get(r.primaryPosition as Position);
    if (!stat) continue;
    stat.registered++;
    const hasEval = r._count.evaluations > 0;
    if (hasEval) stat.evaluated++;
    else if (isActive(r.status)) stat.pending++;
    if (r.status === "DRAFT_ELIGIBLE") stat.eligible++;
  }
  return POSITIONS.map((p) => map.get(p)!);
}

export type NextSession = {
  id: string;
  name: string;
  date: Date;
  startTime: string | null;
  status: SessionStatus;
  calledUp: number;
  present: number;
};

const OPEN_SESSION_PRIORITY: Record<string, number> = { RUNNING: 0, CHECK_IN: 1, PLANNED: 2 };

/** Sessão em andamento, senão em check-in, senão a planejada mais próxima. */
export async function getNextSession(eventId: string): Promise<NextSession | null> {
  const sessions = await prisma.tryoutSession.findMany({
    where: { eventId, status: { in: Object.keys(OPEN_SESSION_PRIORITY) } },
    select: {
      id: true,
      name: true,
      date: true,
      startTime: true,
      status: true,
      _count: { select: { players: true } },
      players: { where: { attendance: "PRESENT" }, select: { id: true } },
    },
  });
  if (sessions.length === 0) return null;
  const now = Date.now();
  sessions.sort(
    (a, b) =>
      OPEN_SESSION_PRIORITY[a.status] - OPEN_SESSION_PRIORITY[b.status] ||
      Math.abs(a.date.getTime() - now) - Math.abs(b.date.getTime() - now),
  );
  const s = sessions[0];
  return {
    id: s.id,
    name: s.name,
    date: s.date,
    startTime: s.startTime,
    status: sessionStatusSchema.parse(s.status),
    calledUp: s._count.players,
    present: s.players.length,
  };
}

/* ------------------------------------------------------------------ */
/* Pendências                                                          */
/* ------------------------------------------------------------------ */

export const PENDENCY_KEYS = [
  "neverPlayed",
  "playedOnce",
  "noEvaluation",
  "secondEvaluation",
  "confirmedNoSession",
  "eligibleNoDraft",
  "presentNoTeam",
] as const;
export type PendencyKey = (typeof PENDENCY_KEYS)[number];

export const PENDENCY_LABELS: Record<PendencyKey, { title: string; description: string }> = {
  neverPlayed: { title: "Nunca jogaram", description: "Ativos sem nenhuma partida de teste." },
  playedOnce: { title: "Jogaram apenas uma vez", description: "Ativos com uma única partida de teste." },
  noEvaluation: { title: "Sem avaliação", description: "Ativos que já jogaram mas não têm avaliação." },
  secondEvaluation: { title: "Segunda avaliação", description: "Marcados para reavaliação." },
  confirmedNoSession: { title: "Confirmados sem sessão", description: "Confirmados que ainda não foram convocados." },
  eligibleNoDraft: { title: "Aptos sem Draft", description: "Aptos ao Draft sem pick confirmado." },
  presentNoTeam: { title: "Presentes sem time de teste", description: "Presentes numa sessão sem entrar em partida dela." },
};

export type PendencyItem = {
  registrationId: string;
  nickname: string;
  name: string | null;
  positions: PositionSet;
  status: RegistrationStatus;
  /** Contexto curto (ex.: sessões em que ficou de fora). */
  detail: string | null;
};

export type Pendencies = Record<PendencyKey, PendencyItem[]>;

export async function getPendencies(eventId: string): Promise<Pendencies> {
  const rows = await prisma.tryoutRegistration.findMany({
    where: { eventId },
    orderBy: [{ registeredAt: "asc" }],
    select: {
      id: true,
      status: true,
      primaryPosition: true,
      secondaryPosition: true,
      tertiaryPosition: true,
      player: { select: { nickname: true, name: true } },
      _count: {
        select: {
          matchPlayers: true,
          sessionPlayers: true,
          evaluations: { where: { deletedAt: null } },
          draftPicks: { where: { status: "CONFIRMED" } },
        },
      },
      sessionPlayers: { where: { attendance: "PRESENT" }, select: { session: { select: { id: true, name: true } } } },
      matchPlayers: { select: { match: { select: { sessionId: true } } } },
    },
  });

  const out: Pendencies = {
    neverPlayed: [],
    playedOnce: [],
    noEvaluation: [],
    secondEvaluation: [],
    confirmedNoSession: [],
    eligibleNoDraft: [],
    presentNoTeam: [],
  };

  for (const r of rows) {
    const status = registrationStatusSchema.safeParse(r.status);
    if (!status.success) continue;
    const base = {
      registrationId: r.id,
      nickname: r.player.nickname,
      name: r.player.name,
      positions: {
        primaryPosition: r.primaryPosition as Position,
        secondaryPosition: (r.secondaryPosition as Position | null) ?? null,
        tertiaryPosition: (r.tertiaryPosition as Position | null) ?? null,
      },
      status: status.data,
    };
    const item = (detail: string | null = null): PendencyItem => ({ ...base, detail });
    const active = isActive(r.status);
    const matches = r._count.matchPlayers;

    if (active && matches === 0) out.neverPlayed.push(item());
    if (active && matches === 1) out.playedOnce.push(item());
    if (active && matches >= 1 && r._count.evaluations === 0) out.noEvaluation.push(item(`${matches} partida(s)`));
    if (status.data === "SECOND_EVALUATION") out.secondEvaluation.push(item());
    if (status.data === "CONFIRMED" && r._count.sessionPlayers === 0) out.confirmedNoSession.push(item());
    if (status.data === "DRAFT_ELIGIBLE" && r._count.draftPicks === 0) out.eligibleNoDraft.push(item());

    if (r.sessionPlayers.length > 0) {
      const playedSessions = new Set(r.matchPlayers.map((m) => m.match.sessionId));
      const missing = r.sessionPlayers.filter((sp) => !playedSessions.has(sp.session.id)).map((sp) => sp.session.name);
      if (missing.length > 0) out.presentNoTeam.push(item(missing.join(", ")));
    }
  }
  return out;
}

export function countPendencies(p: Pendencies): Record<PendencyKey, number> {
  return Object.fromEntries(PENDENCY_KEYS.map((k) => [k, p[k].length])) as Record<PendencyKey, number>;
}
