"use client";

import { useRouter } from "next/navigation";

export function AuditFilter({ actions, current }: { actions: string[]; current: string | null }) {
  const router = useRouter();
  return (
    <label className="flex items-center gap-2">
      <span className="vl-eyebrow">Ação</span>
      <select
        className="h-8 max-w-[260px] border border-line-strong bg-bg px-2 font-mono text-xs outline-none focus-visible:border-brand"
        value={current ?? ""}
        onChange={(e) => {
          const v = e.target.value;
          router.push(v ? `/admin/configuracoes?action=${encodeURIComponent(v)}` : "/admin/configuracoes");
        }}
      >
        <option value="">Todas</option>
        {actions.map((a) => (
          <option key={a} value={a}>
            {a}
          </option>
        ))}
      </select>
    </label>
  );
}
