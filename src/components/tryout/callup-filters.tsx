"use client";

import { useRouter } from "next/navigation";
import { useTransition, type FormEvent } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { POSITION_LABELS, POSITIONS, type Position } from "@/domain/positions";

export function CallupFilters({ sessionId, q, position }: { sessionId: string; q: string; position: Position | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function apply(next: { q: string; position: string }) {
    const params = new URLSearchParams({ tab: "convocacao" });
    if (next.q.trim()) params.set("q", next.q.trim());
    if (next.position) params.set("pos", next.position);
    startTransition(() => router.replace(`/admin/peneira/sessoes/${sessionId}?${params.toString()}`));
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    apply({ q: String(fd.get("q") ?? ""), position: String(fd.get("pos") ?? "") });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-center gap-2">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-text-faint" aria-hidden />
        <Input name="q" defaultValue={q} placeholder="Nickname, nome ou Discord" className="w-64 pl-7" />
      </div>
      <select
        name="pos"
        defaultValue={position ?? ""}
        onChange={(e) => apply({ q: (e.currentTarget.form?.elements.namedItem("q") as HTMLInputElement | null)?.value ?? q, position: e.currentTarget.value })}
        className="h-8 border border-line-strong bg-bg px-2 text-xs font-semibold tracking-wide text-text uppercase outline-none focus-visible:border-brand"
      >
        <option value="">Todas as posições</option>
        {POSITIONS.map((p) => (
          <option key={p} value={p}>
            {POSITION_LABELS[p]}
          </option>
        ))}
      </select>
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        Filtrar
      </Button>
      {q || position ? (
        <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => apply({ q: "", position: "" })}>
          Limpar
        </Button>
      ) : null}
    </form>
  );
}
