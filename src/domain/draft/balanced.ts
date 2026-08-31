import { z } from "zod";
import {
  POSITIONS,
  positionLevel,
  positionSchema,
  PRIORITY_LEVELS,
  type Position,
  type PositionLevel,
  type PositionSet,
} from "@/domain/positions";
import type { Rng } from "@/domain/rng";
import type { PoolEntry } from "./pool";
import { pickRandom, type DrawResult } from "./random";
import { FORMATIONS } from "@/domain/formations";

/** Quantos jogadores de cada posição um time deve ter (modo BALANCED). */
export type Composition = Partial<Record<Position, number>>;

export const compositionSchema = z.partialRecord(positionSchema, z.number().int().min(0).max(30));

export const DEFAULT_COMPOSITION: Composition = { ...FORMATIONS["3-5-2"] };

/** JSON do banco → Composition. Inválido/ausente cai no padrão. */
export function parseComposition(raw: string | null | undefined): Composition {
  if (!raw) return { ...DEFAULT_COMPOSITION };
  try {
    const parsed = compositionSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : { ...DEFAULT_COMPOSITION };
  } catch {
    return { ...DEFAULT_COMPOSITION };
  }
}

export function compositionTotal(composition: Composition): number {
  return POSITIONS.reduce((sum, p) => sum + (composition[p] ?? 0), 0);
}

/** Posições que ainda faltam no time (composição − já preenchidas), com repetição. */
export function missingPositions(composition: Composition, filled: readonly Position[]): Position[] {
  const out: Position[] = [];
  for (const p of POSITIONS) {
    const have = filled.filter((f) => f === p).length;
    const need = (composition[p] ?? 0) - have;
    for (let i = 0; i < need; i++) out.push(p);
  }
  return out;
}

/** Em qual das posições em falta o jogador encaixa melhor (menor nível). */
export function fitPosition(
  entry: PositionSet,
  missing: readonly Position[],
): { position: Position; level: PositionLevel } | null {
  const wanted = new Set(missing);
  for (const level of PRIORITY_LEVELS) {
    for (const position of wanted) {
      if (positionLevel(entry, position) === level) return { position, level };
    }
  }
  return null;
}

/**
 * Recalcula, na ordem dos picks confirmados, a posição em que cada jogador foi
 * encaixado. Determinístico e igual ao que o sorteio decidiu na hora (o
 * sorteio usa exatamente este prefixo), então não precisa de coluna nova.
 * Quem não encaixa em nada que falte fica na primária.
 */
export function assignTeamPositions(picks: readonly PositionSet[], composition: Composition): Position[] {
  const assigned: Position[] = [];
  for (const pick of picks) {
    const fit = fitPosition(pick, missingPositions(composition, assigned));
    assigned.push(fit ? fit.position : pick.primaryPosition);
  }
  return assigned;
}

export type BalancedDrawResult<T extends PoolEntry> = DrawResult<T> & {
  assignedPosition: Position;
  /** Nível (1/2/3) em que o sorteado joga a posição encaixada; null no fallback. */
  level: PositionLevel | null;
  missing: Position[];
  /** true quando caiu no pool inteiro (nada em falta ou ninguém joga o que falta). */
  fallback: boolean;
};

/**
 * Modo BALANCED: entre as posições que o time ainda precisa, forma o conjunto
 * de candidatos com o melhor nível disponível (todos que jogam alguma delas
 * como primária; se ninguém, secundária; se ninguém, terciária) e sorteia
 * uniformemente dentro dele. Sem posição em falta ou sem candidato, vira
 * RANDOM sobre o pool inteiro.
 */
export function pickBalanced<T extends PoolEntry>(
  pool: readonly T[],
  teamPositions: readonly Position[],
  composition: Composition,
  rng: Rng,
): BalancedDrawResult<T> {
  if (pool.length === 0) throw new Error("pickBalanced: pool vazio");
  const missing = missingPositions(composition, teamPositions);
  const wanted = [...new Set(missing)];

  if (wanted.length > 0) {
    for (const level of PRIORITY_LEVELS) {
      const candidates = pool.filter((e) => wanted.some((p) => positionLevel(e, p) === level));
      if (candidates.length === 0) continue;
      const result = rng.pick(candidates);
      const fit = fitPosition(result, missing);
      return {
        candidateSet: candidates.map((e) => e.registrationId),
        result,
        assignedPosition: fit?.position ?? result.primaryPosition,
        level,
        missing,
        fallback: false,
      };
    }
  }

  const random = pickRandom(pool, rng);
  return { ...random, assignedPosition: random.result.primaryPosition, level: null, missing, fallback: true };
}
