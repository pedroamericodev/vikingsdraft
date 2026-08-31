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
        description="Leitura de desempenho para orientar reavaliação, reserva e corte. O ranking não altera status automaticamente."
      />

      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-line pb-3">
        <nav aria-label="Filtro por posição" className="flex flex-wrap gap-x-4 gap-y-2">
          {tabs.map((t) => {
            const active = t.value === position;
            return (
              <Link
                key={t.label}
                href={href(t.value, byPlayed)}
                className={cn(
                  "border-b-2 pb-1 text-[11px] font-semibold tracking-[0.14em] uppercase transition-colors",
                  active ? "border-brand text-brand-bright" : "border-transparent text-text-dim hover:border-text-faint hover:text-text",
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
            "text-[11px] font-semibold tracking-[0.14em] uppercase transition-colors",
            byPlayed ? "text-ok" : "text-text-dim hover:text-text",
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
