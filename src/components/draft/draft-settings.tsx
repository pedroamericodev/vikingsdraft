"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { POSITION_SHORT, POSITIONS, type Position } from "@/domain/positions";
import { DRAFT_MODE_LABELS, DRAFT_MODES, type DraftMode } from "@/domain/statuses";
import { compositionTotal, type Composition } from "@/domain/draft";
import type { BoardTeam } from "@/server/services/draft";
import {
  addTeamAction,
  drawOrderAction,
  removeTeamAction,
  updateDraftSettingsAction,
  updateTeamAction,
} from "@/server/actions/draft";
import { NativeSelect } from "./native-select";

type Props = {
  draft: { id: string; name: string; mode: DraftMode; targetPerTeam: number | null; composition: Composition };
  teams: BoardTeam[];
};

function SettingsForm({ draft }: { draft: Props["draft"] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState(draft.name);
  const [mode, setMode] = useState<DraftMode>(draft.mode);
  const [target, setTarget] = useState(draft.targetPerTeam ? String(draft.targetPerTeam) : "");
  const [composition, setComposition] = useState<Record<Position, string>>(
    () => Object.fromEntries(POSITIONS.map((p) => [p, String(draft.composition[p] ?? 0)])) as Record<Position, string>,
  );

  const compositionValue: Composition = Object.fromEntries(
    POSITIONS.map((p) => [p, Math.max(0, Number(composition[p]) || 0)]),
  );
  const total = compositionTotal(compositionValue);
  const targetNumber = target ? Number(target) : null;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await updateDraftSettingsAction(draft.id, {
            name,
            mode,
            targetPerTeam: targetNumber,
            composition: compositionValue,
          });
          if (!res.ok) toast.error(res.error);
          else {
            toast.success("Configuração salva.");
            router.refresh();
          }
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-[1fr_180px_120px]">
        <div className="space-y-1.5">
          <Label htmlFor="cfg-name" className="vl-eyebrow">
            Nome
          </Label>
          <Input id="cfg-name" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cfg-mode" className="vl-eyebrow">
            Modo
          </Label>
          <NativeSelect id="cfg-mode" value={mode} onChange={(e) => setMode(e.target.value as DraftMode)}>
            {DRAFT_MODES.map((m) => (
              <option key={m} value={m}>
                {DRAFT_MODE_LABELS[m]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cfg-target" className="vl-eyebrow">
            Alvo por time
          </Label>
          <Input
            id="cfg-target"
            type="number"
            min={1}
            max={50}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder="sem limite"
          />
        </div>
      </div>

      {mode === "BALANCED" ? (
        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <span className="vl-eyebrow">Composição por posição</span>
            <span className="text-xs text-text-faint">
              {total} vagas na composição
              {targetNumber != null && total !== targetNumber ? ` · alvo ${targetNumber}` : ""}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {POSITIONS.map((p) => (
              <label key={p} className="flex flex-col gap-1 border border-line bg-black/20 p-2">
                <span className="font-mono text-[10px] font-semibold tracking-wider text-text-dim uppercase">
                  {POSITION_SHORT[p]}
                </span>
                <Input
                  type="number"
                  min={0}
                  max={30}
                  value={composition[p]}
                  onChange={(e) => setComposition((c) => ({ ...c, [p]: e.target.value }))}
                  className="h-7 px-1.5 text-center font-display text-lg font-bold"
                />
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-text-faint">
            O sorteio prioriza quem joga a posição em falta como primária, depois secundária, depois terciária. Nota de
            avaliação nunca entra.
          </p>
        </div>
      ) : null}

      <Button type="submit" size="sm" disabled={pending}>
        Salvar configuração
      </Button>
    </form>
  );
}

function TeamRow({ draftId, team }: { draftId: string; team: BoardTeam }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState(team.name);
  const [shortName, setShortName] = useState(team.shortName ?? "");
  const [captain, setCaptain] = useState(team.captain ?? "");
  const dirty = name !== team.name || shortName !== (team.shortName ?? "") || captain !== (team.captain ?? "");

  return (
    <tr className="border-b border-line last:border-0">
      <td className="w-10 py-1.5 pr-2 font-display text-xl font-extrabold text-text-dim">
        {team.draftOrder ?? "—"}
      </td>
      <td className="py-1.5 pr-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} className="h-7" aria-label="Nome do time" />
      </td>
      <td className="w-24 py-1.5 pr-2">
        <Input
          value={shortName}
          maxLength={6}
          onChange={(e) => setShortName(e.target.value.toUpperCase())}
          className="h-7 font-mono uppercase"
          aria-label="Sigla"
        />
      </td>
      <td className="py-1.5 pr-2">
        <Input value={captain} onChange={(e) => setCaptain(e.target.value)} className="h-7" aria-label="Capitão" placeholder="—" />
      </td>
      <td className="w-32 py-1.5 text-right whitespace-nowrap">
        <Button
          size="sm"
          variant="outline"
          disabled={pending || !dirty}
          onClick={() =>
            startTransition(async () => {
              const res = await updateTeamAction(draftId, team.id, { name, shortName, captain });
              if (!res.ok) toast.error(res.error);
              else router.refresh();
            })
          }
        >
          Salvar
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          className="ml-1 text-danger"
          title="Remover time"
          disabled={pending}
          onClick={() => {
            if (!window.confirm(`Remover o time "${team.name}"? A ordem sorteada será descartada.`)) return;
            startTransition(async () => {
              const res = await removeTeamAction(team.id);
              if (!res.ok) toast.error(res.error);
              else router.refresh();
            });
          }}
        >
          <Trash2 aria-hidden />
        </Button>
      </td>
    </tr>
  );
}

function TeamsEditor({ draftId, teams }: { draftId: string; teams: BoardTeam[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
  const [captain, setCaptain] = useState("");
  const ordered = teams.every((t) => t.draftOrder != null) && teams.length >= 2;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="vl-eyebrow">Times ({teams.length})</span>
        <Button
          size="sm"
          variant={ordered ? "outline" : "default"}
          disabled={pending || teams.length < 2}
          onClick={() =>
            startTransition(async () => {
              const res = await drawOrderAction(draftId);
              if (!res.ok) toast.error(res.error);
              else {
                toast.success("Ordem sorteada.");
                router.refresh();
              }
            })
          }
        >
          {ordered ? "Sortear ordem novamente" : "Sortear ordem dos times"}
        </Button>
      </div>

      {teams.length > 0 ? (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left">
              <th className="vl-eyebrow py-1 pr-2 font-semibold">#</th>
              <th className="vl-eyebrow py-1 pr-2 font-semibold">Nome</th>
              <th className="vl-eyebrow py-1 pr-2 font-semibold">Sigla</th>
              <th className="vl-eyebrow py-1 pr-2 font-semibold">Capitão</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {teams.map((t) => (
              <TeamRow key={t.id} draftId={draftId} team={t} />
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-sm text-text-dim">Nenhum time ainda. Cadastre pelo menos dois.</p>
      )}

      <form
        className="flex flex-wrap items-end gap-2 border-t border-line pt-3"
        onSubmit={(e) => {
          e.preventDefault();
          startTransition(async () => {
            const res = await addTeamAction(draftId, { name, shortName, captain });
            if (!res.ok) toast.error(res.error);
            else {
              setName("");
              setShortName("");
              setCaptain("");
              router.refresh();
            }
          });
        }}
      >
        <div className="min-w-[160px] flex-1 space-y-1">
          <Label htmlFor="team-name" className="vl-eyebrow">
            Novo time
          </Label>
          <Input id="team-name" value={name} onChange={(e) => setName(e.target.value)} className="h-7" required />
        </div>
        <div className="w-24 space-y-1">
          <Label htmlFor="team-short" className="vl-eyebrow">
            Sigla
          </Label>
          <Input
            id="team-short"
            value={shortName}
            maxLength={6}
            onChange={(e) => setShortName(e.target.value.toUpperCase())}
            className="h-7 font-mono uppercase"
          />
        </div>
        <div className="min-w-[140px] flex-1 space-y-1">
          <Label htmlFor="team-captain" className="vl-eyebrow">
            Capitão
          </Label>
          <Input id="team-captain" value={captain} onChange={(e) => setCaptain(e.target.value)} className="h-7" />
        </div>
        <Button type="submit" size="sm" variant="outline" disabled={pending || !name.trim()}>
          Adicionar
        </Button>
      </form>
    </div>
  );
}

/** Configuração editável (SETUP/READY). Em LIVE+ a página mostra só leitura. */
export function DraftSettings({ draft, teams }: Props) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="border border-line bg-bg-alt p-4">
        <h2 className="vl-title mb-4 text-xl">Configuração</h2>
        <SettingsForm draft={draft} />
      </section>
      <section className="border border-line bg-bg-alt p-4">
        <h2 className="vl-title mb-4 text-xl">Times e ordem</h2>
        <TeamsEditor draftId={draft.id} teams={teams} />
      </section>
    </div>
  );
}
