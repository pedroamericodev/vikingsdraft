export type DuplicateReason = "DISCORD" | "EA_ID" | "NICKNAME";

export const DUPLICATE_REASON_LABELS: Record<DuplicateReason, string> = {
  DISCORD: "mesmo Discord",
  EA_ID: "mesmo EA ID",
  NICKNAME: "nickname parecido",
};

export type DuplicateCandidate = {
  nickname?: string | null;
  discord?: string | null;
  eaId?: string | null;
};

export type ExistingPlayerRef = {
  playerId: string;
  nickname: string;
  name?: string | null;
  discord?: string | null;
  eaId?: string | null;
  /** Inscrição no evento corrente, quando houver. */
  registrationId?: string | null;
};

export type DuplicateMatch = {
  playerId: string;
  registrationId: string | null;
  nickname: string;
  name: string | null;
  reason: DuplicateReason;
  /** STRONG = discord/eaId iguais (identidade); WEAK = só o nickname bate. */
  strength: "STRONG" | "WEAK";
};

/** "@Fulano#0001 " → "fulano#0001". */
export function normalizeDiscord(value: string | null | undefined): string | null {
  const v = (value ?? "").trim().replace(/^@+/, "").toLowerCase();
  return v.length > 0 ? v : null;
}

export function normalizeEaId(value: string | null | undefined): string | null {
  const v = (value ?? "").trim().toLowerCase();
  return v.length > 0 ? v : null;
}

/** Sem acento, sem espaço/pontuação, minúsculo: "Jõao_ST" ≈ "joaost". */
export function normalizeNickname(value: string | null | undefined): string | null {
  const v = (value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  return v.length > 0 ? v : null;
}

const REASON_PRIORITY: Record<DuplicateReason, number> = { DISCORD: 0, EA_ID: 1, NICKNAME: 2 };

/**
 * Um match por jogador existente, com o motivo mais forte. Não bloqueia: quem
 * decide é o operador (ou a importação, que só pula match forte).
 */
export function findDuplicateCandidates(
  candidate: DuplicateCandidate,
  existing: readonly ExistingPlayerRef[],
): DuplicateMatch[] {
  const discord = normalizeDiscord(candidate.discord);
  const eaId = normalizeEaId(candidate.eaId);
  const nickname = normalizeNickname(candidate.nickname);

  const matches: DuplicateMatch[] = [];
  for (const p of existing) {
    let reason: DuplicateReason | null = null;
    if (discord && normalizeDiscord(p.discord) === discord) reason = "DISCORD";
    else if (eaId && normalizeEaId(p.eaId) === eaId) reason = "EA_ID";
    else if (nickname && normalizeNickname(p.nickname) === nickname) reason = "NICKNAME";
    if (!reason) continue;
    matches.push({
      playerId: p.playerId,
      registrationId: p.registrationId ?? null,
      nickname: p.nickname,
      name: p.name ?? null,
      reason,
      strength: reason === "NICKNAME" ? "WEAK" : "STRONG",
    });
  }
  return matches.sort((a, b) => REASON_PRIORITY[a.reason] - REASON_PRIORITY[b.reason]);
}
