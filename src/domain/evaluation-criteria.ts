import type { Position } from "./positions";

export type Criterion = { key: string; label: string };

/** Escala de cada critério. */
export const CRITERION_MIN = 1;
export const CRITERION_MAX = 5;

/** Nota geral em escala 0-10, uma casa decimal. */
export const OVERALL_MIN = 0;
export const OVERALL_MAX = 10;

export const GENERAL_CRITERIA: readonly Criterion[] = [
  { key: "positioning", label: "Posicionamento" },
  { key: "decision", label: "Tomada de decisão" },
  { key: "passing", label: "Passe" },
  { key: "control", label: "Controle de bola" },
  { key: "movement", label: "Movimentação" },
  { key: "communication", label: "Comunicação" },
  { key: "teamplay", label: "Jogo coletivo" },
];

export const POSITION_CRITERIA: Record<Position, readonly Criterion[]> = {
  GK: [
    { key: "reflexes", label: "Reflexo" },
    { key: "positioning", label: "Posicionamento" },
    { key: "sweeping", label: "Saída" },
    { key: "distribution", label: "Distribuição" },
  ],
  CB: [
    { key: "positioning", label: "Posicionamento" },
    { key: "anticipation", label: "Antecipação" },
    { key: "cover", label: "Cobertura" },
    { key: "buildup", label: "Saída" },
  ],
  FB: [
    { key: "positioning", label: "Posicionamento" },
    { key: "marking", label: "Marcação" },
    { key: "crossing", label: "Cruzamento" },
    { key: "tracking", label: "Recomposição" },
  ],
  CDM: [
    { key: "positioning", label: "Posicionamento" },
    { key: "marking", label: "Marcação" },
    { key: "circulation", label: "Circulação" },
    { key: "cover", label: "Cobertura" },
  ],
  MID: [
    { key: "vision", label: "Visão" },
    { key: "passing", label: "Passe" },
    { key: "creation", label: "Criação" },
    { key: "movement", label: "Movimentação" },
  ],
  RM: [
    { key: "movement", label: "Movimentação" },
    { key: "passing", label: "Passe" },
    { key: "crossing", label: "Cruzamento" },
    { key: "tracking", label: "Recomposição" },
  ],
  LM: [
    { key: "movement", label: "Movimentação" },
    { key: "passing", label: "Passe" },
    { key: "crossing", label: "Cruzamento" },
    { key: "tracking", label: "Recomposição" },
  ],
  CAM: [
    { key: "vision", label: "Visão" },
    { key: "passing", label: "Passe" },
    { key: "creation", label: "Criação" },
    { key: "movement", label: "Movimentação" },
  ],
  WING: [
    { key: "movement", label: "Movimentação" },
    { key: "dribbling", label: "1x1" },
    { key: "creation", label: "Criação" },
    { key: "tracking", label: "Recomposição" },
  ],
  RW: [
    { key: "movement", label: "Movimentação" },
    { key: "dribbling", label: "1x1" },
    { key: "creation", label: "Criação" },
    { key: "finishing", label: "Finalização" },
  ],
  LW: [
    { key: "movement", label: "Movimentação" },
    { key: "dribbling", label: "1x1" },
    { key: "creation", label: "Criação" },
    { key: "finishing", label: "Finalização" },
  ],
  ST: [
    { key: "movement", label: "Movimentação" },
    { key: "finishing", label: "Finalização" },
    { key: "space", label: "Criação de espaço" },
    { key: "decision", label: "Decisão" },
  ],
};

/** Critérios exibidos no formulário: gerais + específicos da posição jogada. */
export function criteriaFor(position: Position | null): Criterion[] {
  const specific = position ? POSITION_CRITERIA[position] : [];
  const seen = new Set<string>();
  return [...GENERAL_CRITERIA, ...specific].filter((c) => {
    if (seen.has(c.key)) return false;
    seen.add(c.key);
    return true;
  });
}

/** Média dos critérios (1-5) convertida para 0-10, uma casa decimal. */
export function suggestedOverall(scores: Record<string, number>): number | null {
  const values = Object.values(scores).filter((v) => Number.isFinite(v));
  if (values.length === 0) return null;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return Math.round(((mean - CRITERION_MIN) / (CRITERION_MAX - CRITERION_MIN)) * 100) / 10;
}

export function averageOverall(overalls: number[]): number | null {
  if (overalls.length === 0) return null;
  return Math.round((overalls.reduce((a, b) => a + b, 0) / overalls.length) * 100) / 100;
}
