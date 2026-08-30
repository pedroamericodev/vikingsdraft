import "server-only";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { DomainError } from "@/lib/errors";
import { slugify } from "@/domain/format";
import { eventStatusSchema, type EventStatus } from "@/domain/statuses";
import { logAudit } from "./audit";

export const EVENT_COOKIE = "vt_event";

export type EventSummary = {
  id: string;
  publicId: string;
  name: string;
  slug: string;
  status: EventStatus;
  startDate: Date | null;
  endDate: Date | null;
};

const summarySelect = {
  id: true,
  publicId: true,
  name: true,
  slug: true,
  status: true,
  startDate: true,
  endDate: true,
} as const;

function toSummary(e: {
  id: string;
  publicId: string;
  name: string;
  slug: string;
  status: string;
  startDate: Date | null;
  endDate: Date | null;
}): EventSummary {
  return { ...e, status: eventStatusSchema.parse(e.status) };
}

export async function listEvents(): Promise<EventSummary[]> {
  const rows = await prisma.tryoutEvent.findMany({
    orderBy: [{ createdAt: "desc" }],
    select: summarySelect,
  });
  return rows.map(toSummary);
}

/**
 * Evento "corrente" do painel: cookie vt_event, senão o mais recente não
 * arquivado. null quando ainda não existe evento nenhum — as páginas devem
 * mostrar um empty state apontando para /admin/configuracoes.
 */
export async function getCurrentEvent(): Promise<EventSummary | null> {
  const store = await cookies();
  const wanted = store.get(EVENT_COOKIE)?.value;
  if (wanted) {
    const e = await prisma.tryoutEvent.findUnique({ where: { id: wanted }, select: summarySelect });
    if (e) return toSummary(e);
  }
  const e = await prisma.tryoutEvent.findFirst({
    where: { status: { not: "ARCHIVED" } },
    orderBy: [{ createdAt: "desc" }],
    select: summarySelect,
  });
  return e ? toSummary(e) : null;
}

/** Versão para páginas que não fazem sentido sem evento. */
export async function requireCurrentEvent(): Promise<EventSummary> {
  const e = await getCurrentEvent();
  if (!e) throw new DomainError("Nenhum evento de peneira cadastrado.", "NO_EVENT");
  return e;
}

export async function createEvent(
  input: { name: string; slug?: string; description?: string | null; startDate?: Date | null; endDate?: Date | null },
  actor: string,
) {
  const slug = slugify(input.slug?.trim() || input.name);
  if (!slug) throw new DomainError("Nome inválido para gerar o slug.");
  const exists = await prisma.tryoutEvent.findUnique({ where: { slug } });
  if (exists) throw new DomainError(`Já existe um evento com o slug "${slug}".`);
  const event = await prisma.tryoutEvent.create({
    data: {
      name: input.name.trim(),
      slug,
      description: input.description ?? null,
      startDate: input.startDate ?? null,
      endDate: input.endDate ?? null,
    },
    select: summarySelect,
  });
  await logAudit(prisma, { action: "EVENT_CREATED", entity: "TryoutEvent", entityId: event.id, actor });
  return toSummary(event);
}

export async function updateEventStatus(eventId: string, status: EventStatus, actor: string) {
  const event = await prisma.tryoutEvent.update({
    where: { id: eventId },
    data: { status },
    select: summarySelect,
  });
  await logAudit(prisma, {
    action: "EVENT_STATUS_CHANGED",
    entity: "TryoutEvent",
    entityId: eventId,
    payload: { status },
    actor,
  });
  return toSummary(event);
}
