import { z } from "zod";
import { CRITERION_MAX, CRITERION_MIN, OVERALL_MAX, OVERALL_MIN } from "./evaluation-criteria";
import { POSITION_SHORT, positionSchema, isPosition, type Position } from "./positions";

/** criteria JSON: { [criterionKey]: 1..5 }. */
export const criteriaSchema = z.record(z.string().min(1), z.number().int().min(CRITERION_MIN).max(CRITERION_MAX));
export type CriteriaScores = z.infer<typeof criteriaSchema>;

export const overallSchema = z
  .number()
  .min(OVERALL_MIN)
  .max(OVERALL_MAX)
  .transform((v) => roundOverall(v));

export const evaluationInputSchema = z.object({
  registrationId: z.string().min(1),
  sessionId: z.string().min(1).nullable().optional(),
  matchId: z.string().min(1).nullable().optional(),
  positionPlayed: positionSchema.nullable().optional(),
  criteria: criteriaSchema,
  overall: overallSchema,
  comment: z.string().trim().max(2000).nullable().optional(),
  evaluator: z.string().trim().max(80).nullable().optional(),
  isSecond: z.boolean().optional(),
});
export type EvaluationInput = z.infer<typeof evaluationInputSchema>;

export const evaluationPatchSchema = z.object({
  criteria: criteriaSchema.optional(),
  overall: overallSchema.optional(),
  comment: z.string().trim().max(2000).nullable().optional(),
  positionPlayed: positionSchema.nullable().optional(),
});
export type EvaluationPatch = z.infer<typeof evaluationPatchSchema>;

/** Nota geral sempre com uma casa decimal. */
export function roundOverall(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Lê o JSON de critérios gravado no banco; conteúdo inválido vira objeto vazio. */
export function parseCriteria(json: string | null | undefined): CriteriaScores {
  if (!json) return {};
  try {
    const parsed = criteriaSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

/* ------------------------------------------------------------------ */
/* Agregações                                                          */
/* ------------------------------------------------------------------ */

export type EvaluationLike = {
  overall: number;
  positionPlayed: string | null;
  createdAt: Date | string;
  deletedAt?: Date | string | null;
};

export type PositionAggregate = { position: Position; count: number; average: number };

export type EvaluationSummary = {
  count: number;
  /** Média das notas gerais, 2 casas. null sem avaliação. */
  average: number | null;
  last: { overall: number; positionPlayed: Position | null; createdAt: Date } | null;
  byPosition: PositionAggregate[];
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function toDate(v: Date | string): Date {
  return v instanceof Date ? v : new Date(v);
}

/** Avaliações vivas (soft delete fora), da mais antiga para a mais recente. */
export function activeEvaluations<T extends EvaluationLike>(evals: readonly T[]): T[] {
  return evals
    .filter((e) => !e.deletedAt)
    .slice()
    .sort((a, b) => toDate(a.createdAt).getTime() - toDate(b.createdAt).getTime());
}

export function summarizeEvaluations(evals: readonly EvaluationLike[]): EvaluationSummary {
  const active = activeEvaluations(evals);
  if (active.length === 0) return { count: 0, average: null, last: null, byPosition: [] };

  const sum = active.reduce((acc, e) => acc + e.overall, 0);
  const lastRaw = active[active.length - 1];
  const buckets = new Map<Position, { sum: number; count: number }>();
  for (const e of active) {
    if (!isPosition(e.positionPlayed)) continue;
    const b = buckets.get(e.positionPlayed) ?? { sum: 0, count: 0 };
    b.sum += e.overall;
    b.count += 1;
    buckets.set(e.positionPlayed, b);
  }

  return {
    count: active.length,
    average: round2(sum / active.length),
    last: {
      overall: lastRaw.overall,
      positionPlayed: isPosition(lastRaw.positionPlayed) ? lastRaw.positionPlayed : null,
      createdAt: toDate(lastRaw.createdAt),
    },
    byPosition: [...buckets.entries()]
      .map(([position, b]) => ({ position, count: b.count, average: round2(b.sum / b.count) }))
      .sort((a, b) => b.count - a.count || b.average - a.average),
  };
}

/** "Sessão 1 · VOL · 7,7" — linha do histórico compacto. */
export function formatEvaluationLine(e: { sessionName: string | null; positionPlayed: string | null; overall: number }): string {
  const parts = [e.sessionName ?? "Sem sessão"];
  if (isPosition(e.positionPlayed)) parts.push(POSITION_SHORT[e.positionPlayed]);
  parts.push(e.overall.toFixed(1).replace(".", ","));
  return parts.join(" · ");
}

/* ------------------------------------------------------------------ */
/* Decisões da classificação                                           */
/* ------------------------------------------------------------------ */

/** Status que a tela de classificação pode aplicar. Sempre decisão humana. */
export const RANKING_DECISIONS = ["SECOND_EVALUATION", "DRAFT_ELIGIBLE", "RESERVE", "REJECTED"] as const;
export type RankingDecision = (typeof RANKING_DECISIONS)[number];

export const RANKING_DECISION_LABELS: Record<RankingDecision, string> = {
  SECOND_EVALUATION: "2ª avaliação",
  DRAFT_ELIGIBLE: "Aprovar Draft",
  RESERVE: "Reserva",
  REJECTED: "Cortar",
};
