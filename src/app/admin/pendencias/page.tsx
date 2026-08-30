import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { NoEventState } from "@/components/admin/no-event-state";
import { PendencySections } from "@/components/dashboard/pendency-table";
import { getCurrentEvent } from "@/server/services/events";
import { getPendencies, PENDENCY_KEYS, PENDENCY_LABELS } from "@/server/services/dashboard";

export const metadata = { title: "Pendências" };

export default async function PendenciasPage() {
  const event = await getCurrentEvent();
  if (!event) return <NoEventState />;
  const pendencies = await getPendencies(event.id);

  return (
    <div>
      <PageHeader
        eyebrow={event.name}
        title="Pendências"
        description="Quem ainda precisa jogar, ser avaliado, convocado ou sorteado. Cada jogador pode aparecer em mais de uma lista."
      />

      <nav aria-label="Seções" className="vl-scroll-x mb-8 flex gap-1 overflow-x-auto border-b border-line pb-2">
        {PENDENCY_KEYS.map((k) => (
          <Link
            key={k}
            href={`#${k}`}
            className="flex flex-none items-center gap-2 px-3 py-1.5 text-[11px] font-semibold tracking-[0.12em] whitespace-nowrap text-text-dim uppercase hover:text-text"
          >
            {PENDENCY_LABELS[k].title}
            <span className={`font-mono ${pendencies[k].length > 0 ? "text-warn" : "text-text-faint"}`}>
              {pendencies[k].length}
            </span>
          </Link>
        ))}
      </nav>

      <PendencySections pendencies={pendencies} />
    </div>
  );
}
