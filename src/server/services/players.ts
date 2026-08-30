import { prisma, type Db } from "@/lib/prisma";
import { DomainError } from "@/lib/errors";
import {
  positionLevel,
  type Position,
  type PositionLevel,
  type PositionSet,
} from "@/domain/positions";
import {
  INACTIVE_REGISTRATION_STATUSES,
  registrationStatusSchema,
  type RegistrationStatus,
} from "@/domain/statuses";
import {
  findDuplicateCandidates,
  type DuplicateCandidate,
  type DuplicateMatch,
} from "@/domain/duplicates";
import type { PlayerRegistrationInput } from "@/domain/player-input";
import { logAudit } from "./audit";

/* ------------------------------------------------------------------ */
/* Listagem                                                            */
/* ------------------------------------------------------------------ */

export type RegistrationListFilters = {
  /** Busca em nome, nickname, discord e eaId (contains, sem caixa/acento). */
  q?: string;
  pos?: Position;
  /** primary = só quem tem a posição como primária; any = qualquer nível. */
  posLevel?: "primary" | "any";
  status?: RegistrationStatus;
  played?: "yes" | "no";
  evaluated?: "yes" | "no";
  flag?: "second" | "eligible" | "rejected" | "absent";
  /** DraftTeam.id do time final (pick CONFIRMED). */
  team?: string;
};

export type RegistrationListRow = {
  id: string;
  playerId: string;
  nickname: string;
  name: string | null;
  discord: string | null;
  eaId: string | null;
  platform: string | null;
  status: RegistrationStatus;
  positions: PositionSet;
  /** Nível em que joga a posição filtrada (só quando filters.pos foi informado). */
  filteredLevel: PositionLevel | null;
  sessionCount: number;
  matchCount: number;
  evaluationCount: number;
  averageScore: number | null;
  finalTeam: { id: string; name: string } | null;
  registeredAt: Date;
};

export type RegistrationList = {
  /** Total de inscritos no evento, antes dos filtros. */
  total: number;
  rows: RegistrationListRow[];
  /** Times do Draft do evento, para o filtro. */
  teams: { id: string; name: string }[];
};

function fold(s: string | null | undefined): string {
  return (s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

const FLAG_STATUS: Record<NonNullable<RegistrationListFilters["flag"]>, RegistrationStatus> = {
  second: "SECOND_EVALUATION",
  eligible: "DRAFT_ELIGIBLE",
  rejected: "REJECTED",
  absent: "ABSENT",
};

/**
 * Uma query com agregados; filtros e ordenação em memória (evento tem
 * centenas de inscritos, não milhares). SQLite não tem `mode: insensitive`.
 */
export async function getRegistrationList(
  eventId: string,
  filters: RegistrationListFilters = {},
): Promise<RegistrationList> {
  const [regs, teams] = await Promise.all([
    prisma.tryoutRegistration.findMany({
      where: { eventId },
      select: {
        id: true,
        playerId: true,
        status: true,
        registeredAt: true,
        primaryPosition: true,
        secondaryPosition: true,
        tertiaryPosition: true,
        player: { select: { nickname: true, name: true, discord: true, eaId: true, platform: true } },
        _count: { select: { sessionPlayers: true, matchPlayers: true } },
        evaluations: { where: { deletedAt: null }, select: { overall: true } },
        draftPicks: { where: { status: "CONFIRMED" }, select: { team: { select: { id: true, name: true } } } },
      },
    }),
    prisma.draftTeam.findMany({
      where: { draft: { eventId } },
      orderBy: [{ draftOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
  ]);

  let rows: RegistrationListRow[] = regs.map((r) => {
    const positions = {
      primaryPosition: r.primaryPosition as Position,
      secondaryPosition: (r.secondaryPosition as Position | null) ?? null,
      tertiaryPosition: (r.tertiaryPosition as Position | null) ?? null,
    };
    const scores = r.evaluations.map((e) => e.overall);
    return {
      id: r.id,
      playerId: r.playerId,
      nickname: r.player.nickname,
      name: r.player.name,
      discord: r.player.discord,
      eaId: r.player.eaId,
      platform: r.player.platform,
      status: registrationStatusSchema.parse(r.status),
      positions,
      filteredLevel: filters.pos ? positionLevel(positions, filters.pos) : null,
      sessionCount: r._count.sessionPlayers,
      matchCount: r._count.matchPlayers,
      evaluationCount: scores.length,
      averageScore: scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
      finalTeam: r.draftPicks[0]?.team ?? null,
      registeredAt: r.registeredAt,
    };
  });

  const q = fold(filters.q?.trim());
  if (q) {
    rows = rows.filter((r) =>
      [r.nickname, r.name, r.discord, r.eaId].some((v) => fold(v).includes(q)),
    );
  }
  if (filters.pos) {
    const pos = filters.pos;
    rows =
      filters.posLevel === "any"
        ? rows.filter((r) => r.filteredLevel !== null)
        : rows.filter((r) => r.positions.primaryPosition === pos);
  }
  if (filters.status) rows = rows.filter((r) => r.status === filters.status);
  if (filters.played) rows = rows.filter((r) => (r.matchCount > 0) === (filters.played === "yes"));
  if (filters.evaluated) rows = rows.filter((r) => (r.evaluationCount > 0) === (filters.evaluated === "yes"));
  if (filters.flag) {
    const s = FLAG_STATUS[filters.flag];
    rows = rows.filter((r) => r.status === s);
  }
  if (filters.team) rows = rows.filter((r) => r.finalTeam?.id === filters.team);

  const byNick = (a: RegistrationListRow, b: RegistrationListRow) =>
    a.nickname.localeCompare(b.nickname, "pt-BR", { sensitivity: "base" });
  rows.sort(
    filters.pos && filters.posLevel === "any"
      ? (a, b) => (a.filteredLevel ?? 9) - (b.filteredLevel ?? 9) || byNick(a, b)
      : byNick,
  );

  return { total: regs.length, rows, teams };
}

/* ------------------------------------------------------------------ */
/* Perfil                                                              */
/* ------------------------------------------------------------------ */

export async function getRegistrationProfile(registrationId: string) {
  const reg = await prisma.tryoutRegistration.findUnique({
    where: { id: registrationId },
    include: {
      player: true,
      event: { select: { id: true, name: true } },
      sessionPlayers: {
        include: { session: { select: { id: true, name: true, date: true, status: true } } },
        orderBy: { session: { date: "desc" } },
      },
      matchPlayers: {
        include: {
          match: {
            select: {
              id: true,
              name: true,
              teamAName: true,
              teamBName: true,
              scoreA: true,
              scoreB: true,
              createdAt: true,
              session: { select: { id: true, name: true, date: true } },
            },
          },
        },
        orderBy: { match: { createdAt: "desc" } },
      },
      evaluations: {
        where: { deletedAt: null },
        orderBy: { createdAt: "desc" },
        include: { session: { select: { id: true, name: true, date: true } } },
      },
      notes: { orderBy: { createdAt: "desc" } },
      statusHistory: { orderBy: { createdAt: "desc" } },
      draftPicks: {
        where: { status: "CONFIRMED" },
        include: {
          team: { select: { id: true, name: true, shortName: true } },
          draft: { select: { id: true, name: true, status: true } },
        },
      },
    },
  });
  if (!reg) return null;

  const scores = reg.evaluations.map((e) => e.overall);
  return {
    ...reg,
    status: registrationStatusSchema.parse(reg.status),
    positions: {
      primaryPosition: reg.primaryPosition as Position,
      secondaryPosition: (reg.secondaryPosition as Position | null) ?? null,
      tertiaryPosition: (reg.tertiaryPosition as Position | null) ?? null,
    } satisfies PositionSet,
    averageScore: scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
    finalPick: reg.draftPicks[0] ?? null,
  };
}

export type RegistrationProfile = NonNullable<Awaited<ReturnType<typeof getRegistrationProfile>>>;

/* ------------------------------------------------------------------ */
/* Duplicidade                                                         */
/* ------------------------------------------------------------------ */

export type DuplicateReport = DuplicateMatch & { inEvent: boolean };

/**
 * Compara com todos os jogadores da base; marca quem já está inscrito no
 * evento. `excludePlayerId` ignora o próprio registro na edição.
 */
export async function findDuplicatesForEvent(
  eventId: string,
  candidate: DuplicateCandidate,
  excludePlayerId?: string,
  db: Db = prisma,
): Promise<DuplicateReport[]> {
  const players = await db.player.findMany({
    where: excludePlayerId ? { id: { not: excludePlayerId } } : undefined,
    select: {
      id: true,
      nickname: true,
      name: true,
      discord: true,
      eaId: true,
      registrations: { where: { eventId }, select: { id: true } },
    },
  });
  return findDuplicateCandidates(
    candidate,
    players.map((p) => ({
      playerId: p.id,
      nickname: p.nickname,
      name: p.name,
      discord: p.discord,
      eaId: p.eaId,
      registrationId: p.registrations[0]?.id ?? null,
    })),
  ).map((m) => ({ ...m, inEvent: m.registrationId !== null }));
}

/* ------------------------------------------------------------------ */
/* Cadastro / edição                                                   */
/* ------------------------------------------------------------------ */

function splitInput(input: PlayerRegistrationInput) {
  return {
    player: {
      name: input.name,
      nickname: input.nickname,
      discord: input.discord,
      whatsapp: input.whatsapp,
      eaId: input.eaId,
      platform: input.platform,
      city: input.city,
      state: input.state,
      birthDate: input.birthDate,
      notes: input.notes,
    },
    registration: {
      primaryPosition: input.primaryPosition,
      secondaryPosition: input.secondaryPosition,
      tertiaryPosition: input.tertiaryPosition,
      preferredFoot: input.preferredFoot,
      competitiveExperience: input.competitiveExperience,
      previousTeams: input.previousTeams,
      leaguesPlayed: input.leaguesPlayed,
      achievements: input.achievements,
      availability: input.availability,
      registrationSource: input.registrationSource,
    },
  };
}

/**
 * Cria Player + inscrição REGISTERED no evento. Match forte (discord/eaId)
 * com quem já está no evento bloqueia, a menos que `allowDuplicate`.
 */
export async function createRegistration(
  eventId: string,
  input: PlayerRegistrationInput,
  actor: string,
  opts: { allowDuplicate?: boolean } = {},
) {
  const event = await prisma.tryoutEvent.findUnique({ where: { id: eventId }, select: { id: true } });
  if (!event) throw new DomainError("Evento não encontrado.");

  if (!opts.allowDuplicate) {
    const dups = await findDuplicatesForEvent(eventId, input);
    const strong = dups.find((d) => d.strength === "STRONG" && d.inEvent);
    if (strong) {
      throw new DomainError(
        `Já existe inscrição neste evento com o mesmo ${strong.reason === "DISCORD" ? "Discord" : "EA ID"} (${strong.nickname}).`,
        "DUPLICATE",
      );
    }
  }

  const { player, registration } = splitInput(input);
  return prisma.$transaction(async (tx) => {
    const created = await tx.tryoutRegistration.create({
      data: {
        ...registration,
        status: "REGISTERED",
        event: { connect: { id: eventId } },
        player: { create: player },
        statusHistory: { create: { previousStatus: null, newStatus: "REGISTERED", actor } },
      },
      select: { id: true, playerId: true },
    });
    await logAudit(tx, {
      action: "REGISTRATION_CREATED",
      entity: "TryoutRegistration",
      entityId: created.id,
      payload: { playerId: created.playerId, source: input.registrationSource, allowDuplicate: !!opts.allowDuplicate },
      actor,
    });
    return created;
  });
}

export async function updateRegistration(registrationId: string, input: PlayerRegistrationInput, actor: string) {
  const reg = await prisma.tryoutRegistration.findUnique({
    where: { id: registrationId },
    select: { id: true, playerId: true, eventId: true },
  });
  if (!reg) throw new DomainError("Inscrição não encontrada.");

  const { player, registration } = splitInput(input);
  return prisma.$transaction(async (tx) => {
    await tx.player.update({ where: { id: reg.playerId }, data: player });
    const updated = await tx.tryoutRegistration.update({
      where: { id: reg.id },
      data: registration,
      select: { id: true, playerId: true },
    });
    await logAudit(tx, {
      action: "REGISTRATION_UPDATED",
      entity: "TryoutRegistration",
      entityId: reg.id,
      payload: { playerId: reg.playerId },
      actor,
    });
    return updated;
  });
}

export async function getRegistrationForEdit(registrationId: string) {
  return prisma.tryoutRegistration.findUnique({
    where: { id: registrationId },
    include: { player: true },
  });
}

/* ------------------------------------------------------------------ */
/* Observações                                                         */
/* ------------------------------------------------------------------ */

export async function addPlayerNote(registrationId: string, text: string, actor: string) {
  const reg = await prisma.tryoutRegistration.findUnique({ where: { id: registrationId }, select: { id: true } });
  if (!reg) throw new DomainError("Inscrição não encontrada.");
  return prisma.playerNote.create({ data: { registrationId, text: text.trim(), author: actor } });
}

/** Inscrições ativas do evento (para convocação/seleção em lote). */
export function isActiveStatus(status: RegistrationStatus): boolean {
  return !INACTIVE_REGISTRATION_STATUSES.includes(status);
}
