import { Suspense } from "react";
import Link from "next/link";
import { Plus, Upload } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { NoEventState } from "@/components/admin/no-event-state";
import { buttonVariants } from "@/components/ui/button";
import { PlayersFilterBar } from "@/components/players/filter-bar";
import { RegistrationsTable } from "@/components/players/registrations-table";
import { getCurrentEvent } from "@/server/services/events";
import { listOpenSessions } from "@/server/services/session-callups";
import { getRegistrationList, type RegistrationListFilters } from "@/server/services/players";
import { isPosition } from "@/domain/positions";
import { CURRENT_REGISTRATION_STATUSES, type RegistrationStatus } from "@/domain/statuses";

export const metadata = { title: "Jogadores" };

function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

function pick<T extends string>(v: string | undefined, allowed: readonly T[]): T | undefined {
  return v && (allowed as readonly string[]).includes(v) ? (v as T) : undefined;
}

function parseListFilters(sp: Record<string, string | string[] | undefined>): RegistrationListFilters {
  const pos = one(sp.pos);
  return {
    q: one(sp.q) || undefined,
    pos: isPosition(pos) ? pos : undefined,
    posLevel: pick(one(sp.posLevel), ["primary", "any"] as const),
    status: pick(one(sp.status), CURRENT_REGISTRATION_STATUSES) as RegistrationStatus | undefined,
    played: pick(one(sp.played), ["yes", "no"] as const),
    evaluated: pick(one(sp.evaluated), ["yes", "no"] as const),
    flag: pick(one(sp.flag), ["second", "eligible", "rejected", "absent"] as const),
    team: one(sp.team) || undefined,
  };
}

export default async function PlayersPage(props: PageProps<"/admin/jogadores">) {
  const event = await getCurrentEvent();
  if (!event) return <NoEventState />;

  const filters = parseListFilters(await props.searchParams);
  const [list, sessions] = await Promise.all([getRegistrationList(event.id, filters), listOpenSessions(event.id)]);

  return (
    <>
      <PageHeader
        eyebrow={event.name}
        title="Jogadores"
        description={`${list.total} inscritos · ${list.rows.length} exibidos`}
        actions={
          <>
            <Link href="/admin/jogadores/importar" className={buttonVariants({ variant: "outline" })}>
              <Upload data-icon="inline-start" />
              Importar CSV
            </Link>
            <Link href="/admin/jogadores/novo" className={buttonVariants()}>
              <Plus data-icon="inline-start" />
              Novo jogador
            </Link>
          </>
        }
      />
      <Suspense>
        <PlayersFilterBar teams={list.teams} />
      </Suspense>
      <RegistrationsTable
        rows={list.rows}
        sessions={sessions}
        pos={filters.pos ?? null}
        grouped={filters.posLevel === "any"}
      />
    </>
  );
}
