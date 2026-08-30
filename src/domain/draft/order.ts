import type { Rng } from "@/domain/rng";

/** Ordem dos times: embaralhamento determinístico pela seed. */
export function drawOrder<T extends { id: string }>(teams: readonly T[], rng: Rng): T[] {
  return rng.shuffle(teams);
}

export type TurnState = { round: number; currentTeamIndex: number };

/**
 * Ordem fixa por rodada (1,2,3,4,1,2,3,4...), sem snake. Times já completos
 * são pulados; se todos estiverem completos devolve o próximo índice mesmo
 * assim (o sorteio recusa e o operador finaliza).
 */
export function nextTurn(
  state: TurnState,
  teamCount: number,
  isFull: (index: number) => boolean = () => false,
): TurnState {
  if (teamCount <= 0) return state;
  let { round, currentTeamIndex } = state;
  for (let i = 0; i < teamCount; i++) {
    currentTeamIndex++;
    if (currentTeamIndex >= teamCount) {
      currentTeamIndex = 0;
      round++;
    }
    if (!isFull(currentTeamIndex)) break;
  }
  return { round, currentTeamIndex };
}
