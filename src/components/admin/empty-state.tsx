import type { ReactNode } from "react";

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="border border-dashed border-line-strong px-6 py-10 text-center">
      <div className="font-display text-xl font-bold uppercase">{title}</div>
      {description ? <p className="mx-auto mt-2 max-w-[48ch] text-sm text-text-dim">{description}</p> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}
