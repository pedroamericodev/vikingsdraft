import { positionLevel, type Position, type PositionSet } from "./positions";

/**
 * Candidato a uma vaga em time de teste. `waitingSince` é a referência de
 * espera (calledAt da sessão ou registeredAt); `excluded` marca quem já está
 * fora por regra externa (ausente, inativo, já escalado nesta partida).
 */
export type SuggestCandidate = {
  registrationId: string;
  positions: PositionSet;
  matchesPlayed: number;
  evaluationsCount: number;
  waitingSince: Date;
  excluded?: boolean;
};

export type SuggestOptions = {
  /** Ids a excluir além de `excluded` (ex.: já escalados no time em montagem). */
  exclude?: Iterable<string>;
};

/**
 * Ordena os elegíveis para uma posição. Prioridade: nível na posição (1 > 2 >
 * 3; quem não joga a posição sai), menos partidas, menos avaliações, mais
 * tempo esperando. `position` null = vaga livre: ignora o nível e usa a
 * primária de cada um. Duplicados (mesmo registrationId) contam uma vez.
 */
export function rankForPosition(
  position: Position | null,
  candidates: readonly SuggestCandidate[],
  opts: SuggestOptions = {},
): SuggestCandidate[] {
  const excluded = new Set(opts.exclude ?? []);
  const seen = new Set<string>();
  const ranked: { c: SuggestCandidate; level: number }[] = [];
  for (const c of candidates) {
    if (c.excluded || excluded.has(c.registrationId) || seen.has(c.registrationId)) continue;
    seen.add(c.registrationId);
    const level = position ? positionLevel(c.positions, position) : 1;
    if (level === null) continue;
    ranked.push({ c, level });
  }
  ranked.sort(
    (a, b) =>
      a.level - b.level ||
      a.c.matchesPlayed - b.c.matchesPlayed ||
      a.c.evaluationsCount - b.c.evaluationsCount ||
      a.c.waitingSince.getTime() - b.c.waitingSince.getTime(),
  );
  return ranked.map((r) => r.c);
}

export function suggestForPosition(
  position: Position | null,
  candidates: readonly SuggestCandidate[],
  opts: SuggestOptions = {},
): SuggestCandidate | null {
  return rankForPosition(position, candidates, opts)[0] ?? null;
}
