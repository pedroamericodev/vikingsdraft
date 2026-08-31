import { POSITIONS, type Position } from "./positions";

export type FormationId = keyof typeof FORMATIONS;
export type FormationComposition = Partial<Record<Position, number>>;

export const FORMATIONS = {
  "3-1-4-2": { GK: 1, CB: 3, CDM: 1, MID: 2, RM: 1, LM: 1, ST: 2 },
  "3-4-1-2": { GK: 1, CB: 3, MID: 2, RM: 1, LM: 1, CAM: 1, ST: 2 },
  "3-4-2-1": { GK: 1, CB: 3, MID: 2, RM: 1, LM: 1, CAM: 2, ST: 1 },
  "3-4-3": { GK: 1, CB: 3, MID: 2, RM: 1, LM: 1, RW: 1, LW: 1, ST: 1 },
  "3-5-2": { GK: 1, CB: 3, CDM: 2, WING: 2, CAM: 1, ST: 2 },
  "4-1-2-1-2": { GK: 1, CB: 2, FB: 2, CDM: 1, MID: 2, CAM: 1, ST: 2 },
  "4-1-3-2": { GK: 1, CB: 2, FB: 2, CDM: 1, MID: 3, ST: 2 },
  "4-1-4-1": { GK: 1, CB: 2, FB: 2, CDM: 1, MID: 2, RM: 1, LM: 1, ST: 1 },
  "4-2-1-3": { GK: 1, CB: 2, FB: 2, CDM: 2, CAM: 1, RW: 1, LW: 1, ST: 1 },
  "4-2-2-2": { GK: 1, CB: 2, FB: 2, CDM: 2, CAM: 2, ST: 2 },
  "4-2-3-1": { GK: 1, CB: 2, FB: 2, CDM: 2, RM: 1, LM: 1, CAM: 1, ST: 1 },
  "4-2-4": { GK: 1, CB: 2, FB: 2, MID: 2, RW: 1, LW: 1, ST: 2 },
  "4-3-1-2": { GK: 1, CB: 2, FB: 2, MID: 3, CAM: 1, ST: 2 },
  "4-3-2-1": { GK: 1, CB: 2, FB: 2, MID: 3, CAM: 2, ST: 1 },
  "4-3-3": { GK: 1, CB: 2, FB: 2, MID: 3, RW: 1, LW: 1, ST: 1 },
  "4-4-1-1": { GK: 1, CB: 2, FB: 2, MID: 2, RM: 1, LM: 1, CAM: 1, ST: 1 },
  "4-4-2": { GK: 1, CB: 2, FB: 2, MID: 2, RM: 1, LM: 1, ST: 2 },
  "4-5-1": { GK: 1, CB: 2, FB: 2, MID: 3, RM: 1, LM: 1, ST: 1 },
  "5-2-1-2": { GK: 1, CB: 3, WING: 2, CDM: 2, CAM: 1, ST: 2 },
  "5-2-3": { GK: 1, CB: 3, WING: 2, CDM: 2, RW: 1, LW: 1, ST: 1 },
  "5-3-2": { GK: 1, CB: 3, WING: 2, MID: 3, ST: 2 },
  "5-4-1": { GK: 1, CB: 3, WING: 2, MID: 2, RM: 1, LM: 1, ST: 1 },
} as const satisfies Record<string, FormationComposition>;

export const FORMATION_IDS = Object.keys(FORMATIONS) as FormationId[];

export function formationComposition(id: FormationId): Record<Position, number> {
  const preset = FORMATIONS[id] as FormationComposition;
  return Object.fromEntries(POSITIONS.map((position) => [position, preset[position] ?? 0])) as Record<Position, number>;
}

export function findFormation(composition: FormationComposition): FormationId | null {
  return FORMATION_IDS.find((id) => {
    const preset = FORMATIONS[id] as FormationComposition;
    return POSITIONS.every((position) => (composition[position] ?? 0) === (preset[position] ?? 0));
  }) ?? null;
}
