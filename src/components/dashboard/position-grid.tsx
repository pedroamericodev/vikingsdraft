import Link from "next/link";
import { POSITION_LABELS, POSITION_SHORT } from "@/domain/positions";
import type { PositionStats } from "@/server/services/dashboard";

function Cell({ value, label, accent = false }: { value: number; label: string; accent?: boolean }) {
  return (
    <div className="border-t border-line pt-2">
      <div className={`font-display text-2xl leading-[0.9] font-extrabold ${accent ? "text-brand-soft" : "text-text"}`}>
        {value}
      </div>
      <div className="mt-1 text-[9px] font-semibold tracking-[0.16em] text-text-dim uppercase">{label}</div>
    </div>
  );
}

/** Seis colunas fixas — uma por posição primária, sempre na mesma ordem. */
export function PositionGrid({ stats }: { stats: PositionStats[] }) {
  return (
    <div className="grid grid-cols-2 gap-px border border-line bg-line md:grid-cols-3 lg:grid-cols-6">
      {stats.map((s) => (
        <Link
          key={s.position}
          href={`/admin/jogadores?pos=${s.position}&posLevel=primary`}
          className="group flex flex-col bg-bg-alt px-4 pt-3 pb-4 transition-colors hover:bg-surface-hover"
          title={`${POSITION_LABELS[s.position]} — ver jogadores`}
        >
          <div className="flex items-baseline justify-between">
            <span className="font-display text-[clamp(30px,3.4vw,44px)] leading-[0.9] font-extrabold tracking-[0.02em] uppercase group-hover:text-brand-soft">
              {POSITION_SHORT[s.position]}
            </span>
            <span className="vl-eyebrow">{s.registered} inscr.</span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3">
            <Cell value={s.evaluated} label="Avaliados" />
            <Cell value={s.pending} label="Pendentes" />
            <Cell value={s.eligible} label="Aptos" accent />
          </div>
        </Link>
      ))}
    </div>
  );
}
