import { prisma } from "@/lib/prisma";
import { DomainError } from "@/lib/errors";
import { eventStatusSchema, type EventStatus } from "@/domain/statuses";
import type { PositionSet } from "@/domain/positions";
import type { PublicRegistrationData } from "@/components/public/registration-schema";
import { logAudit } from "./audit";

export const PUBLIC_ACTOR = "public";

export type PublicEvent = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  startDate: Date | null;
  endDate: Date | null;
  status: EventStatus;
  /** Só neste estado o formulário aceita inscrição. */
  open: boolean;
};

export async function getPublicEvent(slug: string): Promise<PublicEvent | null> {
  if (!slug) return null;
  const e = await prisma.tryoutEvent.findUnique({
    where: { slug },
    select: { id: true, name: true, slug: true, description: true, startDate: true, endDate: true, status: true },
  });
  if (!e) return null;
  const status = eventStatusSchema.parse(e.status);
  return { ...e, status, open: status === "REGISTRATION_OPEN" };
}

export type PublicRegistrationResult = {
  registrationId: string;
  nickname: string;
  positions: PositionSet;
  eventName: string;
};

const norm = (v: string | null | undefined) => (v ?? "").trim().toLowerCase();
const blank = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

/**
 * Inscrição pública. Duplicidade forte dentro do evento: mesmo Discord ou
 * mesmo EA ID (comparação sem caixa) bloqueia. Cria sempre um Player novo —
 * a base é por evento e o cadastro vem do próprio jogador.
 */
export async function createPublicRegistration(
  slug: string,
  input: PublicRegistrationData,
  meta: { ip?: string | null } = {},
): Promise<PublicRegistrationResult> {
  const event = await getPublicEvent(slug);
  if (!event || !event.open) throw new DomainError("Inscrições encerradas.", "REGISTRATION_CLOSED");

  const discord = norm(input.discord);
  const eaId = norm(input.eaId);

  const existing = await prisma.tryoutRegistration.findMany({
    where: { eventId: event.id },
    select: { player: { select: { discord: true, eaId: true } } },
  });
  for (const r of existing) {
    if (norm(r.player.discord) === discord) {
      throw new DomainError("Já existe inscrição com este Discord neste evento.", "DUPLICATE");
    }
    if (eaId && norm(r.player.eaId) === eaId) {
      throw new DomainError("Já existe inscrição com este EA ID neste evento.", "DUPLICATE");
    }
  }

  const positions: PositionSet = {
    primaryPosition: input.primaryPosition,
    secondaryPosition: input.secondaryPosition ?? null,
    tertiaryPosition: input.tertiaryPosition ?? null,
  };

  const registration = await prisma.$transaction(async (tx) => {
    const player = await tx.player.create({
      data: {
        name: blank(input.name),
        nickname: input.nickname.trim(),
        discord: input.discord.trim(),
        whatsapp: blank(input.whatsapp),
        eaId: blank(input.eaId),
        platform: input.platform ?? null,
        city: blank(input.city),
        state: input.state ?? null,
        birthDate: input.birthDate ? new Date(input.birthDate + "T00:00:00Z") : null,
      },
      select: { id: true, nickname: true },
    });
    const reg = await tx.tryoutRegistration.create({
      data: {
        playerId: player.id,
        eventId: event.id,
        ...positions,
        preferredFoot: input.preferredFoot ?? null,
        competitiveExperience: blank(input.competitiveExperience),
        previousTeams: blank(input.previousTeams),
        leaguesPlayed: blank(input.leaguesPlayed),
        achievements: blank(input.achievements),
        availability: blank(input.availability),
        registrationSource: "FORM",
        status: "REGISTERED",
      },
      select: { id: true },
    });
    await tx.registrationStatusHistory.create({
      data: {
        registrationId: reg.id,
        previousStatus: null,
        newStatus: "REGISTERED",
        reason: "Inscrição pelo formulário público",
        actor: PUBLIC_ACTOR,
      },
    });
    await logAudit(tx, {
      action: "PUBLIC_REGISTRATION",
      entity: "TryoutRegistration",
      entityId: reg.id,
      payload: { eventId: event.id, playerId: player.id, source: "FORM", ip: meta.ip ?? null },
      actor: PUBLIC_ACTOR,
    });
    return { id: reg.id, nickname: player.nickname };
  });

  return { registrationId: registration.id, nickname: registration.nickname, positions, eventName: event.name };
}

/* ------------------------------------------------------------------ */
/* Rate limit em memória (por instância; suficiente para um formulário) */
/* ------------------------------------------------------------------ */

export type RateLimiter = {
  /** true se a chamada pode prosseguir. */
  allow: (key: string, now?: number) => boolean;
};

export function createRateLimiter(max: number, windowMs: number): RateLimiter {
  const hits = new Map<string, number[]>();
  return {
    allow(key, now = Date.now()) {
      const since = now - windowMs;
      const recent = (hits.get(key) ?? []).filter((t) => t > since);
      if (recent.length >= max) {
        hits.set(key, recent);
        return false;
      }
      recent.push(now);
      hits.set(key, recent);
      if (hits.size > 5000) {
        for (const [k, v] of hits) if (v.every((t) => t <= since)) hits.delete(k);
      }
      return true;
    },
  };
}
