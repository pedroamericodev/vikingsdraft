import { cn } from "@/lib/utils";

/** "67 / 119 avaliados" com barra fina azul, no estilo da landing. */
export function ProgressBar({
  value,
  total,
  label,
  className,
}: {
  value: number;
  total: number;
  label: string;
  className?: string;
}) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <div className={cn("border-t border-line-strong pt-3", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <div className="font-display text-2xl leading-none font-extrabold uppercase">
          {value} <span className="text-text-faint">/ {total}</span>{" "}
          <span className="text-base text-text-dim">{label}</span>
        </div>
        <div className="font-mono text-xs text-text-dim">{pct}%</div>
      </div>
      <div
        className="mt-2 h-[3px] w-full bg-white/10"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={value}
        aria-label={label}
      >
        <div className="h-full bg-brand transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
