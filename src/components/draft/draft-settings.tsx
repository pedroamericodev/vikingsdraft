"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { POSITION_SHORT, POSITIONS, type Position } from "@/domain/positions";
import { findFormation, formationComposition, FORMATION_IDS, type FormationId } from "@/domain/formations";
import type { DraftMode } from "@/domain/statuses";
import { compositionTotal, type Composition } from "@/domain/draft";
import type { BoardTeam } from "@/server/services/draft";
import {
  addTeamAction,
  autoDrawTeamsAction,
  drawOrderAction,
  removeTeamAction,
  updateDraftSettingsAction,
  updateTeamAction,
} from "@/server/actions/draft";
import { NativeSelect } from "./native-select";

type Props = {
  draft: { id: string; name: string; mode: DraftMode; targetPerTeam: number | null; composition: Composition };
  teams: BoardTeam[];
  poolTotal: number;
};

function SettingsForm({ draft }: { draft: Props["draft"] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState(draft.name);
  const [composition, setComposition] = useState<Record<Position, string>>(
    () => Object.fromEntries(POSITIONS.map((p) => [p, String(draft.composition[p] ?? 0)])) as Record<Position, string>,
  );

  const compositionValue: Composition = Object.fromEntries(
    POSITIONS.map((p) => [p, Math.max(0, Number(composition[p]) || 0)]),
  );
  const total = compositionTotal(compositionValue);
  const selectedFormation = findFormation(compositionValue) ?? "CUSTOM";

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await updateDraftSettingsAction(draft.id, {
            name,
            mode: "BALANCED",
            targetPerTeam: 11,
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
      <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
        <div className="space-y-1.5">
          <Label htmlFor="cfg-name" className="vl-eyebrow">
            Nome
          </Label>
          <Input id="cfg-name" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <Label className="vl-eyebrow">
            Regra do sorteio
          </Label>
          <div className="flex h-9 items-center border border-line bg-black/20 px-3 text-sm text-text-dim">
            Por posição · 11 jogadores
          </div>
        </div>
      </div>

      <div>
          <div className="mb-3 grid gap-3 sm:grid-cols-[180px_1fr] sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="draft-formation" className="vl-eyebrow">
                Formação
              </Label>
              <NativeSelect
                id="draft-formation"
                value={selectedFormation}
                onChange={(e) => {
                  if (e.target.value === "CUSTOM") return;
                  const preset = formationComposition(e.target.value as FormationId);
                  setComposition(
                    Object.fromEntries(POSITIONS.map((p) => [p, String(preset[p])])) as Record<Position, string>,
                  );
                }}
              >
                {FORMATION_IDS.map((id) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
                <option value="CUSTOM">Personalizada</option>
              </NativeSelect>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="vl-eyebrow">Composição automática</span>
              <span className="text-xs text-text-faint">{total} vagas</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {POSITIONS.filter((p) => (compositionValue[p] ?? 0) > 0).map((p) => (
              <div key={p} className="border border-line bg-black/20 px-3 py-2 font-mono text-xs font-semibold">
                {compositionValue[p]} {POSITION_SHORT[p]}
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-text-faint">
            O sorteio prioriza quem joga a posição em falta como primária, depois secundária, depois terciária. Nota de
            avaliação nunca entra.
          </p>
      </div>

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

function TeamsEditor({ draftId, teams, poolTotal }: { draftId: string; teams: BoardTeam[]; poolTotal: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
  const [captain, setCaptain] = useState("");
  const [teamCount, setTeamCount] = useState("2");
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
        <div className="space-y-3 border border-brand/40 bg-brand/5 p-3">
          <div>
            <div className="vl-eyebrow text-brand-soft">Sorteio automático</div>
            <p className="mt-1 text-xs text-text-dim">
              Gera nomes aleatórios e monta os times pela formação. Se faltar uma posição, usa um jogador humano restante e sinaliza o improviso.
            </p>
            <p className="mt-2 text-sm font-semibold text-brand-soft">
              {Math.floor(poolTotal / 11)} times completos por quantidade · {poolTotal} jogadores disponíveis
            </p>
          </div>
          <div className="flex items-end gap-2">
            <div className="w-28 space-y-1">
              <Label htmlFor="auto-team-count" className="vl-eyebrow">
                Qtd. times
              </Label>
              <Input
                id="auto-team-count"
                type="number"
                min={2}
                max={12}
                value={teamCount}
                onChange={(e) => setTeamCount(e.target.value)}
                className="h-8"
              />
            </div>
            <Button
              type="button"
              disabled={pending || Number(teamCount) < 2 || Number(teamCount) > 12}
              onClick={() =>
                startTransition(async () => {
                  const result = await autoDrawTeamsAction(draftId, { teamCount: Number(teamCount) });
                  if (!result.ok) {
                    toast.error(result.error);
                    return;
                  }
                  toast.success(`${result.data.teamCount} times montados · ${result.data.outOfPosition} improvisos por posição.`);
                  router.refresh();
                })
              }
            >
              Sortear times por posição
            </Button>
          </div>
        </div>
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
export function DraftSettings({ draft, teams, poolTotal }: Props) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="border border-line bg-bg-alt p-4">
        <h2 className="vl-title mb-4 text-xl">Configuração</h2>
        <SettingsForm draft={draft} />
      </section>
      <section className="border border-line bg-bg-alt p-4">
        <h2 className="vl-title mb-4 text-xl">Times e ordem</h2>
        <TeamsEditor draftId={draft.id} teams={teams} poolTotal={poolTotal} />
      </section>
    </div>
  );
}
