"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { PositionStack } from "@/components/domain/position-badge";
import { RegistrationStatusBadge } from "@/components/domain/status-badge";
import { INACTIVE_REGISTRATION_STATUSES } from "@/domain/statuses";
import type { RegistrationOption } from "@/server/services/evaluations";
import { nativeControlClass } from "./field";

function normalize(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Lista de jogadores do evento com busca por nickname; cada item leva ao form. */
export function PlayerPickerList({
  registrations,
  extraParams,
}: {
  registrations: RegistrationOption[];
  /** searchParams repassados ao form (sessionId, matchId, position). */
  extraParams?: Record<string, string>;
}) {
  const [q, setQ] = useState("");
  const href = (id: string) => {
    const p = new URLSearchParams(extraParams);
    p.set("registrationId", id);
    return `/admin/avaliacoes/nova?${p.toString()}`;
  };

  const filtered = useMemo(() => {
    const needle = normalize(q.trim());
    if (!needle) return registrations;
    return registrations.filter((r) => normalize(r.nickname).includes(needle) || (r.name && normalize(r.name).includes(needle)));
  }, [q, registrations]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <label className="relative block">
        <Search width={14} height={14} aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-text-faint" />
        <input
          type="search"
          autoFocus
          placeholder="Buscar por nickname"
          className={`${nativeControlClass} pl-8`}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto border border-line">
        {filtered.length === 0 ? (
          <li className="px-3 py-6 text-center text-sm text-text-faint">Nenhum jogador encontrado.</li>
        ) : (
          filtered.slice(0, 200).map((r) => {
            const inactive = (INACTIVE_REGISTRATION_STATUSES as readonly string[]).includes(r.status);
            return (
              <li key={r.id}>
                <Link
                  href={href(r.id)}
                  className={`flex items-center justify-between gap-3 px-3 py-2 hover:bg-surface-hover ${inactive ? "opacity-60" : ""}`}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{r.nickname}</span>
                    {r.name ? <span className="block truncate text-xs text-text-faint">{r.name}</span> : null}
                  </span>
                  <span className="flex flex-none items-center gap-2">
                    <PositionStack set={r} />
                    <RegistrationStatusBadge status={r.status} className="hidden sm:inline-flex" />
                  </span>
                </Link>
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}

export function NewEvaluationButton({ registrations }: { registrations: RegistrationOption[] }) {
  return (
    <Sheet>
      <SheetTrigger render={<Button />}>Nova avaliação</SheetTrigger>
      <SheetContent side="right" className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="vl-title text-2xl">Avaliar jogador</SheetTitle>
          <SheetDescription>Escolha a inscrição para abrir o formulário.</SheetDescription>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col px-4 pb-4">
          <PlayerPickerList registrations={registrations} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
