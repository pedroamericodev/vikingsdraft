import { z } from "zod";

/**
 * Fonte única das posições. Código interno (GK, CB...) é o que vai no banco,
 * no CSV e na API; os labels são só apresentação.
 */
export const POSITIONS = ["GK", "CB", "FB", "WING", "CDM", "MID", "RM", "LM", "CAM", "RW", "LW", "ST"] as const;
export type Position = (typeof POSITIONS)[number];

export const POSITION_LABELS: Record<Position, string> = {
  GK: "GOL",
  CB: "ZAG",
  FB: "LATERAL",
  WING: "ALA",
  CDM: "VOL",
  MID: "MEIO-CAMPISTA",
  RM: "MEIA DIREITA",
  LM: "MEIA ESQUERDA",
  CAM: "MEIA OFENSIVO",
  RW: "PONTA DIREITA",
  LW: "PONTA ESQUERDA",
  ST: "ATACANTE",
};

/** Abreviação para tabelas densas e badges. */
export const POSITION_SHORT: Record<Position, string> = {
  GK: "GOL",
  CB: "ZAG",
  FB: "LAT",
  WING: "ALA",
  CDM: "VOL",
  MID: "MC",
  RM: "MD",
  LM: "ME",
  CAM: "MEI",
  RW: "PD",
  LW: "PE",
  ST: "ATA",
};

export const positionSchema = z.enum(POSITIONS);

export function isPosition(value: unknown): value is Position {
  return typeof value === "string" && (POSITIONS as readonly string[]).includes(value);
}

/**
 * Aceita código, label, abreviação e variações comuns de planilha
 * ("goleiro", "meia", "ponta", "atacante"...). Retorna null se não reconhecer.
 */
export function parsePosition(raw: string | null | undefined): Position | null {
  if (!raw) return null;
  const v = raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ");
  if (!v || v === "-" || v === "—") return null;
  if (isPosition(v)) return v;
  const aliases: Record<string, Position> = {
    GOL: "GK",
    GOLEIRO: "GK",
    ZAG: "CB",
    ZAGUEIRO: "CB",
    LAT: "FB",
    LATERAL: "FB",
    LD: "FB",
    LE: "FB",
    RB: "FB",
    LB: "FB",
    ALA: "WING",
    "ALA OU PONTA": "WING",
    "ALA/PONTA": "WING",
    VOL: "CDM",
    VOLANTE: "CDM",
    MC: "MID",
    "MEIO CAMPO": "MID",
    "MEIO-CAMPO": "MID",
    MEIOCAMPO: "MID",
    CM: "MID",
    MD: "RM",
    RM: "RM",
    "MEIA DIREITA": "RM",
    ME: "LM",
    LM: "LM",
    "MEIA ESQUERDA": "LM",
    MEI: "CAM",
    CAM: "CAM",
    MEIA: "CAM",
    "MEIA OFENSIVO": "CAM",
    PD: "RW",
    RW: "RW",
    "PONTA DIREITA": "RW",
    PE: "LW",
    LW: "LW",
    "PONTA ESQUERDA": "LW",
    PONTA: "WING",
    ATA: "ST",
    ATACANTE: "ST",
    CF: "ST",
  };
  return aliases[v] ?? null;
}

export const PRIORITY_LEVELS = [1, 2, 3] as const;
export type PositionLevel = (typeof PRIORITY_LEVELS)[number];

export const LEVEL_LABELS: Record<PositionLevel, string> = {
  1: "PRIMÁRIA",
  2: "SECUNDÁRIA",
  3: "TERCIÁRIA",
};

export type PositionSet = {
  primaryPosition: Position;
  secondaryPosition: Position | null;
  tertiaryPosition: Position | null;
};

/**
 * Regra central de validação. A base real tem cadastros com posição repetida
 * ("GOL / GOL / GOL"): a importação normaliza repetições para null antes de
 * validar (ver normalizePositionSet), então a regra distinta continua valendo.
 */
export const POSITION_RULES = {
  requireDistinct: true,
  requireSecondary: false,
  requireTertiary: false,
} as const;

export function validatePositionSet(set: PositionSet): string[] {
  const errors: string[] = [];
  const { primaryPosition: p, secondaryPosition: s, tertiaryPosition: t } = set;
  if (POSITION_RULES.requireSecondary && !s) errors.push("Posição secundária é obrigatória.");
  if (POSITION_RULES.requireTertiary && !t) errors.push("Posição terciária é obrigatória.");
  if (POSITION_RULES.requireDistinct) {
    if (s && s === p) errors.push("Secundária não pode ser igual à primária.");
    if (t && t === p) errors.push("Terciária não pode ser igual à primária.");
    if (s && t && s === t) errors.push("Terciária não pode ser igual à secundária.");
  }
  return errors;
}

/**
 * Colapsa repetições: "GK / GK / WING" vira "GK / WING / null". Devolve os
 * avisos gerados para exibir no preview da importação.
 */
export function normalizePositionSet(set: PositionSet): { set: PositionSet; warnings: string[] } {
  const warnings: string[] = [];
  const seen = new Set<Position>([set.primaryPosition]);
  const ordered: (Position | null)[] = [];
  for (const [label, pos] of [
    ["secundária", set.secondaryPosition],
    ["terciária", set.tertiaryPosition],
  ] as const) {
    if (pos && seen.has(pos)) {
      warnings.push(`Posição ${label} repetida (${POSITION_LABELS[pos]}) foi descartada.`);
      continue;
    }
    if (pos) seen.add(pos);
    if (pos) ordered.push(pos);
  }
  return {
    set: {
      primaryPosition: set.primaryPosition,
      secondaryPosition: ordered[0] ?? null,
      tertiaryPosition: ordered[1] ?? null,
    },
    warnings,
  };
}

export const positionSetSchema = z
  .object({
    primaryPosition: positionSchema,
    secondaryPosition: positionSchema.nullable(),
    tertiaryPosition: positionSchema.nullable(),
  })
  .superRefine((set, ctx) => {
    for (const message of validatePositionSet(set)) {
      ctx.addIssue({ code: "custom", message });
    }
  });

/** Em que nível (1/2/3) a inscrição joga a posição; null se não joga. */
export function positionLevel(set: PositionSet, position: Position): PositionLevel | null {
  if (set.primaryPosition === position) return 1;
  if (set.secondaryPosition === position) return 2;
  if (set.tertiaryPosition === position) return 3;
  return null;
}

export function playsPosition(set: PositionSet, position: Position): boolean {
  return positionLevel(set, position) !== null;
}

/** "VOL • MC • ZAG" — formato padrão de exibição das três posições. */
export function formatPositions(set: PositionSet, style: "short" | "label" = "short"): string {
  const dict = style === "short" ? POSITION_SHORT : POSITION_LABELS;
  return [set.primaryPosition, set.secondaryPosition, set.tertiaryPosition]
    .filter((p): p is Position => p !== null)
    .map((p) => dict[p])
    .join(" • ");
}

export function positionsOf(set: PositionSet): Position[] {
  return [set.primaryPosition, set.secondaryPosition, set.tertiaryPosition].filter(
    (p): p is Position => p !== null,
  );
}
