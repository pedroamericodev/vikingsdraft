"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "./field";
import { POSITIONS, POSITION_LABELS } from "@/domain/positions";
import { REGISTRATION_STATUSES, REGISTRATION_STATUS_LABELS } from "@/domain/statuses";

const FILTER_KEYS = ["q", "pos", "posLevel", "status", "played", "evaluated", "flag", "team"] as const;

export function PlayersFilterBar({ teams }: { teams: { id: string; name: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  const get = (k: string) => params.get(k) ?? "";
  const [q, setQ] = useState(get("q"));

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  // Busca com debounce: a URL é o estado, mas não a cada tecla.
  useEffect(() => {
    if (q === get("q")) return;
    const t = setTimeout(() => update({ q }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const hasFilters = FILTER_KEYS.some((k) => params.get(k));

  return (
    <div className="mb-4 flex flex-wrap items-end gap-2 border border-line bg-bg-alt p-3" data-pending={pending || undefined}>
      <div className="flex min-w-[200px] flex-1 flex-col gap-1">
        <span className="vl-eyebrow">Busca</span>
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="nickname, nome, discord, EA ID"
          aria-label="Buscar jogador"
        />
      </div>

      <div className="flex flex-col gap-1">
        <span className="vl-eyebrow">Posição</span>
        <div className="flex">
          <NativeSelect value={get("pos")} onChange={(e) => update({ pos: e.target.value })} aria-label="Posição" className="w-auto">
            <option value="">Todas</option>
            {POSITIONS.map((p) => (
              <option key={p} value={p}>
                {POSITION_LABELS[p]}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            value={get("posLevel") || "primary"}
            onChange={(e) => update({ posLevel: e.target.value === "primary" ? "" : e.target.value })}
            aria-label="Nível da posição"
            className="w-auto border-l-0"
            disabled={!get("pos")}
          >
            <option value="primary">Só primária</option>
            <option value="any">Qualquer nível</option>
          </NativeSelect>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <span className="vl-eyebrow">Status</span>
        <NativeSelect value={get("status")} onChange={(e) => update({ status: e.target.value, flag: "" })} aria-label="Status" className="w-auto">
          <option value="">Todos</option>
          {REGISTRATION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {REGISTRATION_STATUS_LABELS[s]}
            </option>
          ))}
        </NativeSelect>
      </div>

      <div className="flex flex-col gap-1">
        <span className="vl-eyebrow">Jogou</span>
        <NativeSelect value={get("played")} onChange={(e) => update({ played: e.target.value })} aria-label="Jogou partida" className="w-auto">
          <option value="">—</option>
          <option value="yes">Sim</option>
          <option value="no">Não</option>
        </NativeSelect>
      </div>

      <div className="flex flex-col gap-1">
        <span className="vl-eyebrow">Avaliado</span>
        <NativeSelect value={get("evaluated")} onChange={(e) => update({ evaluated: e.target.value })} aria-label="Avaliado" className="w-auto">
          <option value="">—</option>
          <option value="yes">Sim</option>
          <option value="no">Não</option>
        </NativeSelect>
      </div>

      <div className="flex flex-col gap-1">
        <span className="vl-eyebrow">Marcador</span>
        <NativeSelect value={get("flag")} onChange={(e) => update({ flag: e.target.value, status: "" })} aria-label="Marcador" className="w-auto">
          <option value="">—</option>
          <option value="second">2ª avaliação</option>
          <option value="eligible">Apto ao Draft</option>
          <option value="rejected">Cortados</option>
          <option value="absent">Ausentes</option>
        </NativeSelect>
      </div>

      {teams.length > 0 ? (
        <div className="flex flex-col gap-1">
          <span className="vl-eyebrow">Time final</span>
          <NativeSelect value={get("team")} onChange={(e) => update({ team: e.target.value })} aria-label="Time final" className="w-auto">
            <option value="">Todos</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </NativeSelect>
        </div>
      ) : null}

      {hasFilters ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setQ("");
            update(Object.fromEntries(FILTER_KEYS.map((k) => [k, ""])));
          }}
        >
          Limpar
        </Button>
      ) : null}
    </div>
  );
}
