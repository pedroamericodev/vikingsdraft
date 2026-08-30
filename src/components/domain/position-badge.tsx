import { cn } from "@/lib/utils";
import {
  POSITION_LABELS,
  POSITION_SHORT,
  type Position,
  type PositionLevel,
  type PositionSet,
} from "@/domain/positions";

const LEVEL_CLASS: Record<PositionLevel, string> = {
  1: "border-brand/60 bg-brand/15 text-brand-bright",
  2: "border-line-strong bg-white/5 text-text-muted",
  3: "border-line text-text-dim",
};

/** Badge de posição; o nível (1/2/3) muda o peso visual. */
export function PositionBadge({
  position,
  level = 1,
  className,
}: {
  position: Position;
  level?: PositionLevel;
  className?: string;
}) {
  return (
    <span
      title={`${POSITION_LABELS[position]} (${level === 1 ? "primária" : level === 2 ? "secundária" : "terciária"})`}
      className={cn(
        "inline-flex h-5 items-center border px-1.5 font-mono text-[10px] font-semibold tracking-wider uppercase",
        LEVEL_CLASS[level],
        className,
      )}
    >
      {POSITION_SHORT[position]}
    </span>
  );
}

/** As três posições em linha: "VOL • MC • ZAG" com pesos por nível. */
export function PositionStack({ set, className }: { set: PositionSet; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      <PositionBadge position={set.primaryPosition} level={1} />
      {set.secondaryPosition ? <PositionBadge position={set.secondaryPosition} level={2} /> : null}
      {set.tertiaryPosition ? <PositionBadge position={set.tertiaryPosition} level={3} /> : null}
    </span>
  );
}
