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
    <div className={cn("border border-line bg-black/25 px-4 py-3", className)}>
      <div
        className={cn(
          "font-display text-[clamp(26px,3vw,36px)] leading-[0.9] font-extrabold uppercase",
          accent ? "text-brand-soft" : "text-text",
        )}
      >
        {value}
      </div>
      <div className="mt-1.5 text-[10px] font-semibold tracking-[0.16em] text-text-dim uppercase">{label}</div>
      {hint ? <div className="mt-1 text-xs text-text-faint">{hint}</div> : null}
    </div>
  );
}
