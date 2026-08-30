"use client";

import { useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { POSITIONS, POSITION_SHORT } from "@/domain/positions";
import { nativeControlClass } from "./field";

type Props = {
  sessions: { id: string; name: string }[];
  sessionId: string;
  position: string;
  q: string;
};

/** Filtros da lista: a URL é o estado; cada mudança faz replace com os searchParams. */
export function EvaluationsFilters({ sessions, sessionId, position, q }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [search, setSearch] = useState(q);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function apply(patch: Record<string, string>) {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    router.replace(`${pathname}?${next.toString()}`);
  }

  function onSearch(value: string) {
    setSearch(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => apply({ q: value }), 300);
  }

  return (
    <div className="mb-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_180px_140px]">
      <input
        type="search"
        placeholder="Buscar jogador"
        className={nativeControlClass}
        value={search}
        onChange={(e) => onSearch(e.target.value)}
      />
      <select className={nativeControlClass} value={sessionId} onChange={(e) => apply({ sessionId: e.target.value })}>
        <option value="">Todas as sessões</option>
        {sessions.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <select className={nativeControlClass} value={position} onChange={(e) => apply({ position: e.target.value })}>
        <option value="">Toda posição</option>
        {POSITIONS.map((p) => (
          <option key={p} value={p}>
            {POSITION_SHORT[p]}
          </option>
        ))}
      </select>
    </div>
  );
}
