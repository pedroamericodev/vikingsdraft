import Link from "next/link";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/admin/page-header";
import { NoEventState } from "@/components/admin/no-event-state";
import { RankingTable } from "@/components/evaluations/ranking-table";
import { getCurrentEvent } from "@/server/services/events";
import { getRanking } from "@/server/services/ranking";
import { isPosition, POSITIONS, POSITION_SHORT, type Position } from "@/domain/positions";

function first(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

function href(position: Position | null, byPlayed: boolean) {
  const p = new URLSearchParams();
  if (position) p.set("position", position);
  if (byPlayed) p.set("byPlayed", "1");
  const qs = p.toString();
  return qs ? `/admin/classificacao?${qs}` : "/admin/classificacao";
}

export default async function RankingPage({ searchParams }: PageProps<"/admin/classificacao">) {
  const event = await getCurrentEvent();
  if (!event) return <NoEventState />;

  const sp = await searchParams;
  const positionRaw = first(sp.position);
  const position = isPosition(positionRaw) ? positionRaw : null;
  const byPlayed = first(sp.byPlayed) === "1";

  const rows = await getRanking(event.id, { position, byPlayed });

  const tabs: { label: string; value: Position | null }[] = [
    { label: "GERAL", value: null },
    ...POSITIONS.map((p) => ({ label: POSITION_SHORT[p], value: p })),
  ];

  return (
    <>
      <PageHeader
        eyebrow={event.name}
        title="Classificação"
        description="Ranking de apoio por média das avaliações. A decisão de aprovar, reservar ou cortar é sempre humana: nada muda de status automaticamente."
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Filtro por posição" className="flex flex-wrap gap-1">
          {tabs.map((t) => {
            const active = t.value === position;
            return (
              <Link
                key={t.label}
                href={href(t.value, byPlayed)}
                className={cn(
                  "border px-3 py-1.5 text-[11px] font-semibold tracking-[0.14em] uppercase transition-colors",
                  active ? "border-brand bg-brand/15 text-brand-bright" : "border-line-strong text-text-dim hover:border-white hover:text-text",
                )}
              >
                {t.label}
              </Link>
            );
          })}
        </nav>
        <Link
          href={href(position, !byPlayed)}
          aria-pressed={byPlayed}
          className={cn(
            "border px-3 py-1.5 text-[11px] font-semibold tracking-[0.14em] uppercase transition-colors",
            byPlayed ? "border-ok/60 bg-ok/10 text-ok" : "border-line-strong text-text-dim hover:border-white hover:text-text",
          )}
          title="Com o toggle ligado, o filtro usa a posição jogada nas avaliações em vez da posição primária da inscrição."
        >
          Por posição jogada{byPlayed ? ": ligado" : ""}
        </Link>
      </div>

      <RankingTable rows={rows} />
    </>
  );
}
