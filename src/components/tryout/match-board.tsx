"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { PositionStack } from "@/components/domain/position-badge";
import { DEFAULT_COMPOSITION } from "@/domain/lineup";
import {
  POSITION_LABELS,
  POSITION_SHORT,
  POSITIONS,
  formatPositions,
  positionLevel,
  type Position,
} from "@/domain/positions";
import { suggestForPosition } from "@/domain/suggest";
import type { MatchTeam } from "@/domain/statuses";
import {
  assignMatchPlayerAction,
  buildLineupsAction,
  removeMatchPlayerAction,
  updateMatchPlayerAction,
} from "@/server/actions/matches";
import type { LineupPlayer, MatchCandidate, MatchLineup } from "@/server/services/matches";

type SlotPos = Position | "FLEX";
const SLOT_ORDER: readonly SlotPos[] = [...POSITIONS, "FLEX"];
type Adjust = Partial<Record<SlotPos, number>>;
type Slot = { key: string; team: MatchTeam; position: Position | null };

const LEVEL_TAG = ["P", "S", "T"] as const;

function baseCounts(): Record<SlotPos, number> {
  const c = Object.fromEntries(SLOT_ORDER.map((p) => [p, 0])) as Record<SlotPos, number>;
  for (const p of DEFAULT_COMPOSITION) c[p ?? "FLEX"]++;
  return c;
}

/**
 * Vagas vazias = composição (padrão + ajustes do operador) menos escalados,
 * por posição. Escalado além da cota da posição consome vaga livre.
 */
function emptySlots(team: MatchTeam, filled: LineupPlayer[], adjust: Adjust): Slot[] {
  const target = baseCounts();
  for (const p of SLOT_ORDER) target[p] = Math.max(0, target[p] + (adjust[p] ?? 0));
  const used = Object.fromEntries(SLOT_ORDER.map((p) => [p, 0])) as Record<SlotPos, number>;
  for (const f of filled) used[f.position]++;
  let overflow = 0;
  const out: Slot[] = [];
  for (const p of POSITIONS) {
    const remaining = target[p] - used[p];
    if (remaining < 0) overflow += -remaining;
    for (let i = 0; i < remaining; i++) out.push({ key: `${team}-${p}-${i}`, team, position: p });
  }
  const flex = target.FLEX - overflow;
  for (let i = 0; i < flex; i++) out.push({ key: `${team}-FLEX-${i}`, team, position: null });
  return out;
}

function optionLabel(c: MatchCandidate, position: Position | null): string {
  const level = position ? positionLevel(c.positions, position) : null;
  const tag = position ? (level ? LEVEL_TAG[level - 1] : "—") + " · " : "";
  return `${tag}${c.nickname} — ${formatPositions(c.positions)}`;
}

function sortForSlot(list: MatchCandidate[], position: Position | null): MatchCandidate[] {
  return [...list].sort((a, b) => {
    if (position) {
      const la = positionLevel(a.positions, position) ?? 9;
      const lb = positionLevel(b.positions, position) ?? 9;
      if (la !== lb) return la - lb;
    }
    return a.nickname.localeCompare(b.nickname, "pt-BR", { sensitivity: "base" });
  });
}

const selectClass =
  "h-8 min-w-0 flex-1 border border-line-strong bg-bg px-2 text-xs text-text outline-none focus-visible:border-brand disabled:opacity-60";

export function MatchBoard({
  match,
  candidates,
  sessionId,
}: {
  match: MatchLineup;
  candidates: MatchCandidate[];
  sessionId: string;
}) {
  const [adjust, setAdjust] = useState<Record<MatchTeam, Adjust>>({ A: {}, B: {} });
  const [picked, setPicked] = useState<Record<string, string | undefined>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const locked = match.endedAt !== null;

  const inLineup = useMemo(() => new Set([...match.A, ...match.B].map((p) => p.registrationId)), [match]);
  const available = useMemo(
    () => candidates.filter((c) => !c.excluded && !inLineup.has(c.registrationId)),
    [candidates, inLineup],
  );
  const byId = useMemo(() => new Map(candidates.map((c) => [c.registrationId, c])), [candidates]);
  const isEmpty = match.A.length === 0 && match.B.length === 0;

  function assign(slot: Slot, registrationId: string) {
    const c = byId.get(registrationId);
    if (!c) return;
    const position = slot.position ?? c.positions.primaryPosition;
    setBusy(slot.key);
    startTransition(async () => {
      const res = await assignMatchPlayerAction(match.id, registrationId, slot.team, position);
      setBusy(null);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setPicked((prev) => ({ ...prev, [slot.key]: undefined }));
    });
  }

  function suggest(slot: Slot) {
    const s = suggestForPosition(slot.position, available, { exclude: inLineup });
    if (!s) {
      toast.error(slot.position ? `Ninguém disponível joga ${POSITION_LABELS[slot.position]}.` : "Ninguém disponível.");
      return;
    }
    setPicked((prev) => ({ ...prev, [slot.key]: s.registrationId }));
  }

  function bump(team: MatchTeam, p: SlotPos, delta: number) {
    setAdjust((prev) => ({ ...prev, [team]: { ...prev[team], [p]: (prev[team][p] ?? 0) + delta } }));
  }

  function changePosition(mp: LineupPlayer, position: Position) {
    setBusy(mp.id);
    startTransition(async () => {
      const res = await updateMatchPlayerAction(mp.id, { position });
      setBusy(null);
      if (!res.ok) toast.error(res.error);
    });
  }

  function swapTeam(mp: LineupPlayer) {
    setBusy(mp.id);
    startTransition(async () => {
      const res = await updateMatchPlayerAction(mp.id, { team: mp.team === "A" ? "B" : "A" });
      setBusy(null);
      if (!res.ok) toast.error(res.error);
    });
  }

  function remove(mp: LineupPlayer) {
    setBusy(mp.id);
    startTransition(async () => {
      const res = await removeMatchPlayerAction(mp.id);
      setBusy(null);
      if (!res.ok) toast.error(res.error);
    });
  }

  function buildAll() {
    startTransition(async () => {
      const res = await buildLineupsAction(match.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setAdjust({ A: {}, B: {} });
      toast.success(`Times montados: ${res.data.A} × ${res.data.B}.`);
    });
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3 text-xs text-text-dim">
        <span>
          <span className="font-mono text-text">{available.length}</span> presentes disponíveis
        </span>
        {locked ? <span className="text-warn">Partida encerrada: escalação travada.</span> : null}
        {isEmpty && !locked ? (
          <Button size="sm" className="ml-auto" disabled={pending || available.length === 0} onClick={buildAll}>
            <Sparkles data-icon="inline-start" />
            Montar times
          </Button>
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {(["A", "B"] as const).map((team) => (
          <TeamPanel
            key={team}
            team={team}
            name={team === "A" ? match.teamAName : match.teamBName}
            filled={match[team]}
            slots={emptySlots(team, match[team], adjust[team])}
            available={available}
            byId={byId}
            picked={picked}
            busy={busy}
            locked={locked}
            pending={pending}
            evalBase={`/admin/avaliacoes/nova?sessionId=${sessionId}&matchId=${match.id}`}
            onPick={(slot, id) => setPicked((prev) => ({ ...prev, [slot.key]: id || undefined }))}
            onAssign={assign}
            onSuggest={suggest}
            onAddSlot={(p) => bump(team, p, 1)}
            onRemoveSlot={(slot) => bump(team, slot.position ?? "FLEX", -1)}
            onChangePosition={changePosition}
            onSwapTeam={swapTeam}
            onRemove={remove}
          />
        ))}
      </div>
    </div>
  );
}

function TeamPanel({
  team,
  name,
  filled,
  slots,
  available,
  byId,
  picked,
  busy,
  locked,
  pending,
  evalBase,
  onPick,
  onAssign,
  onSuggest,
  onAddSlot,
  onRemoveSlot,
  onChangePosition,
  onSwapTeam,
  onRemove,
}: {
  team: MatchTeam;
  name: string;
  filled: LineupPlayer[];
  slots: Slot[];
  available: MatchCandidate[];
  byId: Map<string, MatchCandidate>;
  picked: Record<string, string | undefined>;
  busy: string | null;
  locked: boolean;
  pending: boolean;
  evalBase: string;
  onPick: (slot: Slot, id: string) => void;
  onAssign: (slot: Slot, id: string) => void;
  onSuggest: (slot: Slot) => void;
  onAddSlot: (p: SlotPos) => void;
  onRemoveSlot: (slot: Slot) => void;
  onChangePosition: (mp: LineupPlayer, position: Position) => void;
  onSwapTeam: (mp: LineupPlayer) => void;
  onRemove: (mp: LineupPlayer) => void;
}) {
  const sorted = [...filled].sort(
    (a, b) => POSITIONS.indexOf(a.position) - POSITIONS.indexOf(b.position) || a.nickname.localeCompare(b.nickname),
  );

  return (
    <section className="border border-line bg-bg-alt">
      <header className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
        <div className="flex items-baseline gap-2">
          <span className="vl-eyebrow">Time {team}</span>
          <span className="font-display text-lg font-extrabold uppercase">{name}</span>
        </div>
        <span className="font-mono text-xs text-text-dim">
          {filled.length} escalado{filled.length === 1 ? "" : "s"}
        </span>
      </header>

      <ul className="divide-y divide-line">
        {sorted.map((mp) => {
          const offPrimary = mp.position !== mp.positions.primaryPosition;
          const rowBusy = busy === mp.id;
          return (
            <li key={mp.id} className={cn("flex items-center gap-2 px-3 py-1.5", rowBusy && "opacity-60")}>
              <select
                value={mp.position}
                disabled={locked || pending}
                onChange={(e) => onChangePosition(mp, e.currentTarget.value as Position)}
                title={offPrimary ? `Jogando fora da primária (${POSITION_SHORT[mp.positions.primaryPosition]})` : "Posição na partida"}
                className={cn(
                  "h-7 w-[4.5rem] border bg-bg px-1 font-mono text-[11px] font-semibold uppercase outline-none focus-visible:border-brand",
                  offPrimary ? "border-warn/60 text-warn" : "border-line-strong text-brand-bright",
                )}
                aria-label={`Posição de ${mp.nickname}`}
              >
                {POSITIONS.map((p) => (
                  <option key={p} value={p}>
                    {POSITION_SHORT[p]}
                  </option>
                ))}
              </select>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{mp.nickname}</div>
                <PositionStack set={mp.positions} />
              </div>
              <Link
                href={`${evalBase}&registrationId=${mp.registrationId}&position=${mp.position}`}
                className="h-7 border border-brand/50 px-2 text-[10px] leading-7 font-semibold tracking-[0.12em] text-brand-soft uppercase hover:bg-brand/10"
              >
                Avaliar
              </Link>
              <Button
                size="xs"
                variant="ghost"
                disabled={locked || pending}
                title={`Mover para o time ${team === "A" ? "B" : "A"}`}
                onClick={() => onSwapTeam(mp)}
              >
                → {team === "A" ? "B" : "A"}
              </Button>
              <Button size="icon-xs" variant="ghost" disabled={locked || pending} title="Remover da partida" onClick={() => onRemove(mp)}>
                <X />
              </Button>
            </li>
          );
        })}

        {!locked
          ? slots.map((slot) => {
              const options = sortForSlot(available, slot.position);
              const value = picked[slot.key] ?? "";
              const chosen = value ? byId.get(value) : undefined;
              const slotBusy = busy === slot.key;
              return (
                <li key={slot.key} className={cn("flex items-center gap-2 px-3 py-1.5", slotBusy && "opacity-60")}>
                  <span
                    className={cn(
                      "inline-flex h-7 w-[4.5rem] items-center justify-center border border-dashed font-mono text-[11px] font-semibold uppercase",
                      slot.position ? "border-line-strong text-text-dim" : "border-line text-text-faint",
                    )}
                  >
                    {slot.position ? POSITION_SHORT[slot.position] : "Livre"}
                  </span>
                  <select
                    value={value}
                    disabled={pending || options.length === 0}
                    onChange={(e) => {
                      const id = e.currentTarget.value;
                      if (id) onAssign(slot, id);
                      else onPick(slot, "");
                    }}
                    className={selectClass}
                    aria-label={`Escalar ${slot.position ? POSITION_LABELS[slot.position] : "vaga livre"} no time ${team}`}
                  >
                    <option value="">{options.length === 0 ? "Ninguém disponível" : "Escolher jogador…"}</option>
                    {options.map((c) => (
                      <option key={c.registrationId} value={c.registrationId}>
                        {optionLabel(c, slot.position)}
                      </option>
                    ))}
                  </select>
                  {chosen ? (
                    <Button size="xs" disabled={pending} onClick={() => onAssign(slot, chosen.registrationId)}>
                      Confirmar
                    </Button>
                  ) : (
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={pending || options.length === 0}
                      title="Sugere quem joga a posição, com menos partidas e avaliações"
                      onClick={() => onSuggest(slot)}
                    >
                      <Sparkles data-icon="inline-start" />
                      Sugerir
                    </Button>
                  )}
                  <Button size="icon-xs" variant="ghost" disabled={pending} title="Remover vaga" onClick={() => onRemoveSlot(slot)}>
                    <X />
                  </Button>
                </li>
              );
            })
          : null}
      </ul>

      {!locked ? (
        <footer className="flex items-center gap-2 border-t border-line px-3 py-2">
          <span className="text-[10px] tracking-[0.14em] text-text-faint uppercase">Adicionar vaga</span>
          <select
            value=""
            disabled={pending}
            onChange={(e) => {
              const v = e.currentTarget.value as SlotPos | "";
              if (v) onAddSlot(v);
            }}
            className="h-7 border border-line-strong bg-bg px-1.5 text-[11px] text-text outline-none focus-visible:border-brand"
            aria-label={`Adicionar vaga no time ${team}`}
          >
            <option value="">—</option>
            {POSITIONS.map((p) => (
              <option key={p} value={p}>
                {POSITION_LABELS[p]}
              </option>
            ))}
            <option value="FLEX">Livre</option>
          </select>
        </footer>
      ) : null}
    </section>
  );
}
