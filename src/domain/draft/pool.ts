import { POSITIONS, type Position, type PositionSet } from "@/domain/positions";

/**
 * Pool de sorteio = inscrições do evento com status apto (DRAFT_ELIGIBLE) que
 * ainda não têm pick ativo (PENDING/CONFIRMED) neste draft.
 *
 * A NOTA DE AVALIAÇÃO NUNCA ENTRA NO SORTEIO. Este módulo (e todo
 * src/domain/draft) só conhece identificador e posições declaradas no
 * cadastro; não lê Evaluation nem overall. O balanceamento usa apenas
 * posição/nível — nunca desempenho.
 */
export const POOL_STATUSES = ["DRAFT_ELIGIBLE"] as const;

export type PoolEntry = PositionSet & { registrationId: string };

/**
 * Remove quem já tem pick ativo e ordena por registrationId. A ordem importa:
 * o resultado de uma seed depende da ordem do pool, então ela precisa ser
 * determinística para o sorteio ser reproduzível na auditoria.
 */
export function buildPool<T extends PoolEntry>(eligible: readonly T[], activeRegistrationIds: Iterable<string>): T[] {
  const taken = new Set(activeRegistrationIds);
  return eligible
    .filter((e) => !taken.has(e.registrationId))
    .sort((a, b) => (a.registrationId < b.registrationId ? -1 : a.registrationId > b.registrationId ? 1 : 0));
}

export function emptyPositionCount(): Record<Position, number> {
  return Object.fromEntries(POSITIONS.map((p) => [p, 0])) as Record<Position, number>;
}

/** Contagem por posição primária, na ordem canônica de POSITIONS. */
export function countByPrimary(pool: readonly PositionSet[]): Record<Position, number> {
  const out = emptyPositionCount();
  for (const e of pool) out[e.primaryPosition]++;
  return out;
}
