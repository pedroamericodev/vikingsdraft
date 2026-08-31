import { cn } from "@/lib/utils";

/** Número grande + label — mesma composição da faixa de números do League. */
export function StatTile({
  value,
  label,
  hint,
  accent = false,
  className,
}: {
  value: React.ReactNode;
  label: string;
  hint?: string;
  accent?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "border border-line border-t-2 border-t-text-faint/50 bg-bg-alt px-4 py-3 transition-colors hover:bg-surface-hover",
        accent && "border-t-brand",
        className,
      )}
    >
      <div
        className={cn(
          "font-display text-[clamp(30px,3.2vw,42px)] leading-[0.85] font-bold uppercase tabular-nums",
          accent ? "text-brand-soft" : "text-text",
        )}
      >
        {value}
      </div>
      <div className="mt-2 font-mono text-[9px] font-semibold tracking-[0.1em] text-text-dim uppercase">{label}</div>
      {hint ? <div className="mt-1 text-[11px] text-text-faint">{hint}</div> : null}
    </div>
  );
}
