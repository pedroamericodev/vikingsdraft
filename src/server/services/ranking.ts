import { prisma } from "@/lib/prisma";
import { DomainError } from "@/lib/errors";
import { isPosition, type Position } from "@/domain/positions";
import { registrationStatusSchema, type RegistrationStatus } from "@/domain/statuses";
import { summarizeEvaluations, type RankingDecision } from "@/domain/evaluation";
import { changeRegistrationStatus } from "./registration-status";

export type RankingRow = {
  rank: number;
  registrationId: string;
  player: { id: string; nickname: string; name: string | null };
  status: RegistrationStatus;
  primaryPosition: Position;
  secondaryPosition: Position | null;
  tertiaryPosition: Position | null;
  matches: number;
  evaluations: number;
  average: number | null;
  last: { overall: number; positionPlayed: Position | null; createdAt: Date } | null;
};

export type RankingOptions = {
  /** Filtra por posição primária da inscrição; com byPlayed, pela posição jogada nas avaliações. */
  position?: Position | null;
  byPlayed?: boolean;
};

function asPosition(v: string | null): Position | null {
  return isPosition(v) ? v : null;
}

/**
 * Ranking de apoio: uma consulta (inscrições + avaliações vivas + contagem de
 * partidas), agregação em memória. Ordena por média desc; sem avaliação vai
 * para o fim. É insumo para decisão humana — nunca muda status sozinho.
 */
export async function getRanking(eventId: string, opts: RankingOptions = {}): Promise<RankingRow[]> {
  const position = opts.position ?? null;
  const byPlayed = Boolean(opts.byPlayed && position);

  const regs = await prisma.tryoutRegistration.findMany({
    where: {
      eventId,
      ...(position && !byPlayed ? { primaryPosition: position } : {}),
      ...(byPlayed ? { evaluations: { some: { deletedAt: null, positionPlayed: position } } } : {}),
    },
    select: {
      id: true,
      status: true,
      primaryPosition: true,
      secondaryPosition: true,
      tertiaryPosition: true,
      player: { select: { id: true, nickname: true, name: true } },
      _count: { select: { matchPlayers: true } },
      evaluations: {
        where: { deletedAt: null, ...(byPlayed ? { positionPlayed: position } : {}) },
        select: { overall: true, positionPlayed: true, createdAt: true },
      },
    },
  });

  const rows = regs.map((r) => {
    const s = summarizeEvaluations(r.evaluations);
    return {
      rank: 0,
      registrationId: r.id,
      player: r.player,
      status: registrationStatusSchema.parse(r.status),
      primaryPosition: asPosition(r.primaryPosition) ?? "MID",
      secondaryPosition: asPosition(r.secondaryPosition),
      tertiaryPosition: asPosition(r.tertiaryPosition),
      matches: r._count.matchPlayers,
      evaluations: s.count,
      average: s.average,
      last: s.last,
    } satisfies RankingRow;
  });

  rows.sort((a, b) => {
    if (a.average === null && b.average === null) return a.player.nickname.localeCompare(b.player.nickname);
    if (a.average === null) return 1;
    if (b.average === null) return -1;
    return b.average - a.average || b.evaluations - a.evaluations || a.player.nickname.localeCompare(b.player.nickname);
  });
  rows.forEach((r, i) => (r.rank = i + 1));
  return rows;
}

/**
 * Aplica a mesma decisão a várias inscrições do evento. Transição inválida em
 * uma linha não derruba as outras: volta em `failed` para a UI mostrar.
 */
export async function applyRankingDecision(
  eventId: string,
  registrationIds: string[],
  newStatus: RankingDecision,
  reason: string | null,
  actor: string,
) {
  const regs = await prisma.tryoutRegistration.findMany({
    where: { id: { in: registrationIds }, eventId },
    select: { id: true },
  });
  if (regs.length !== registrationIds.length) throw new DomainError("Alguma inscrição não pertence ao evento corrente.");

  const failed: { id: string; error: string }[] = [];
  let changed = 0;
  for (const registrationId of registrationIds) {
    try {
      await changeRegistrationStatus({ registrationId, newStatus, reason: reason || "Decisão na classificação", actor });
      changed++;
    } catch (err) {
      if (err instanceof DomainError) failed.push({ id: registrationId, error: err.message });
      else throw err;
    }
  }
  return { changed, failed };
}
