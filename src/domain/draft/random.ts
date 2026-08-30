import type { Rng } from "@/domain/rng";
import type { PoolEntry } from "./pool";

export type DrawResult<T extends PoolEntry> = {
  /** Ids efetivamente considerados no sorteio (vai para a trilha). */
  candidateSet: string[];
  result: T;
};

/** Modo RANDOM: uniforme sobre o pool inteiro. */
export function pickRandom<T extends PoolEntry>(pool: readonly T[], rng: Rng): DrawResult<T> {
  if (pool.length === 0) throw new Error("pickRandom: pool vazio");
  return { candidateSet: pool.map((e) => e.registrationId), result: rng.pick(pool) };
}
