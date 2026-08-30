import type { ReactNode } from "react";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
      <div className="min-w-0">
        {eyebrow ? <div className="vl-eyebrow mb-2">{eyebrow}</div> : null}
        <h1 className="vl-title text-[clamp(26px,3.2vw,40px)]">{title}</h1>
        {description ? <p className="mt-2 max-w-[60ch] text-sm text-text-dim">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
