import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Controles nativos (select/input) no visual do painel: retos, fundo escuro. */
export const nativeControlClass =
  "h-9 w-full border border-line-strong bg-bg px-2 text-sm text-text outline-none focus-visible:border-brand disabled:opacity-60";

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("flex flex-col gap-1.5", className)}>
      <span className="vl-eyebrow">{label}</span>
      {children}
      {hint ? <span className="text-xs text-text-faint">{hint}</span> : null}
    </label>
  );
}
