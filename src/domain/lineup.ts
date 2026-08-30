import type { Position } from "./positions";
import type { MatchTeam } from "./statuses";
import type { Rng } from "./rng";
import { suggestForPosition, type SuggestCandidate } from "./suggest";

/** Vaga de um time: posição fixa ou null = livre (usa a primária do escolhido). */
export type LineupSlot = Position | null;

/** Composição sugerida de 11: sem lateral no Pro Clubs, ala/ponta cobre o lado. */
export const DEFAULT_COMPOSITION: readonly LineupSlot[] = [
  "GK",
  "CB",
  "CB",
  "CDM",
  "MID",
  "MID",
  "WING",
  "WING",
  "ST",
  "ST",
  null,
];

export type LineupAssignment = { registrationId: string; position: Position };
export type Lineups = Record<MatchTeam, LineupAssignment[]>;

/**
 * Monta dois times alternando vaga a vaga (A, B, A, B...) com
 * suggestForPosition, para que quem jogou menos entre primeiro nos dois
 * lados. Nunca repete jogador. Vagas sem candidato elegível ficam vazias.
 * `rng` embaralha os candidatos antes: como a ordenação é estável, só
 * desempata quem está em pé de igualdade.
 */
export function buildLineups(
  composition: readonly LineupSlot[],
  candidates: readonly SuggestCandidate[],
  rng?: Rng,
): Lineups {
  const pool = rng ? rng.shuffle(candidates) : [...candidates];
  const used = new Set<string>();
  const lineups: Lineups = { A: [], B: [] };
  for (const slot of composition) {
    for (const team of ["A", "B"] as const) {
      const pick = suggestForPosition(slot, pool, { exclude: used });
      if (!pick) continue;
      used.add(pick.registrationId);
      lineups[team].push({
        registrationId: pick.registrationId,
        position: slot ?? pick.positions.primaryPosition,
      });
    }
  }
  return lineups;
}
