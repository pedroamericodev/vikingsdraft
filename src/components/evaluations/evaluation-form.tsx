"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { POSITIONS, POSITION_LABELS, type Position } from "@/domain/positions";
import { criteriaFor, OVERALL_MAX, OVERALL_MIN, suggestedOverall } from "@/domain/evaluation-criteria";
import { roundOverall, type CriteriaScores } from "@/domain/evaluation";
import { formatScore } from "@/domain/format";
import { createEvaluationAction, updateEvaluationAction } from "@/server/actions/evaluations";
import type { SessionOption } from "@/server/services/evaluations";
import { CriteriaInput } from "./criteria-input";
import { Field, nativeControlClass } from "./field";

export type EvaluationFormValues = {
  sessionId: string | null;
  matchId: string | null;
  positionPlayed: Position;
  criteria: CriteriaScores;
  overall: number | null;
  comment: string;
  evaluator: string;
  isSecond: boolean;
};

type Props = {
  registrationId: string;
  sessions: SessionOption[];
  initial: EvaluationFormValues;
  /** Para onde ir depois de salvar. */
  redirectTo: string;
} & ({ mode: "create" } | { mode: "edit"; evaluationId: string });

function matchLabel(m: SessionOption["matches"][number], index: number) {
  return m.name ?? `Partida ${index + 1} · ${m.teamAName} x ${m.teamBName}`;
}

export function EvaluationForm(props: Props) {
  const { registrationId, sessions, initial, redirectTo } = props;
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [values, setValues] = useState<EvaluationFormValues>(initial);
  const [overallText, setOverallText] = useState(initial.overall === null ? "" : String(initial.overall));

  const criteria = useMemo(() => criteriaFor(values.positionPlayed), [values.positionPlayed]);
  const visibleScores = useMemo(() => {
    const keys = new Set(criteria.map((c) => c.key));
    return Object.fromEntries(Object.entries(values.criteria).filter(([k]) => keys.has(k)));
  }, [criteria, values.criteria]);
  const suggestion = suggestedOverall(visibleScores);
  const filled = Object.keys(visibleScores).length;

  const sessionMatches = values.sessionId ? (sessions.find((s) => s.id === values.sessionId)?.matches ?? []) : [];

  function set<K extends keyof EvaluationFormValues>(key: K, value: EvaluationFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  function onSessionChange(sessionId: string) {
    setValues((v) => ({ ...v, sessionId: sessionId || null, matchId: null }));
  }

  function submit() {
    const overall = overallText.trim() === "" ? null : Number(overallText.replace(",", "."));
    if (overall === null || !Number.isFinite(overall) || overall < OVERALL_MIN || overall > OVERALL_MAX) {
      toast.error("Informe a nota geral entre 0 e 10.");
      return;
    }
    if (filled === 0) {
      toast.error("Preencha ao menos um critério.");
      return;
    }
    const rounded = roundOverall(overall);

    startTransition(async () => {
      const res =
        props.mode === "create"
          ? await createEvaluationAction({
              registrationId,
              sessionId: values.sessionId,
              matchId: values.matchId,
              positionPlayed: values.positionPlayed,
              criteria: visibleScores,
              overall: rounded,
              comment: values.comment || null,
              evaluator: values.evaluator || null,
              isSecond: values.isSecond,
            })
          : await updateEvaluationAction({
              id: props.evaluationId,
              patch: {
                positionPlayed: values.positionPlayed,
                criteria: visibleScores,
                overall: rounded,
                comment: values.comment || null,
              },
            });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(props.mode === "create" ? "Avaliação registrada." : "Avaliação atualizada.");
      router.push(redirectTo);
      router.refresh();
    });
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {props.mode === "create" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Sessão" hint="Opcional. Selecionar a partida preenche a sessão.">
            <select
              className={nativeControlClass}
              value={values.sessionId ?? ""}
              disabled={pending}
              onChange={(e) => onSessionChange(e.target.value)}
            >
              <option value="">Sem sessão</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Partida">
            <select
              className={nativeControlClass}
              value={values.matchId ?? ""}
              disabled={pending}
              onChange={(e) => {
                const matchId = e.target.value || null;
                const owner = sessions.find((s) => s.matches.some((m) => m.id === matchId));
                setValues((v) => ({ ...v, matchId, sessionId: owner?.id ?? v.sessionId }));
              }}
            >
              <option value="">Sem partida</option>
              {values.sessionId
                ? sessionMatches.map((m, i) => (
                    <option key={m.id} value={m.id}>
                      {matchLabel(m, i)}
                    </option>
                  ))
                : sessions
                    .filter((s) => s.matches.length > 0)
                    .map((s) => (
                      <optgroup key={s.id} label={s.name}>
                        {s.matches.map((m, i) => (
                          <option key={m.id} value={m.id}>
                            {matchLabel(m, i)}
                          </option>
                        ))}
                      </optgroup>
                    ))}
            </select>
          </Field>
        </div>
      ) : null}

      <Field label="Posição jogada" hint="Muda os critérios específicos abaixo.">
        <select
          className={nativeControlClass}
          value={values.positionPlayed}
          disabled={pending}
          onChange={(e) => set("positionPlayed", e.target.value as Position)}
        >
          {POSITIONS.map((p) => (
            <option key={p} value={p}>
              {POSITION_LABELS[p]}
            </option>
          ))}
        </select>
      </Field>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between">
          <span className="vl-eyebrow">Critérios (1-5)</span>
          <span className="text-xs text-text-faint">
            {filled}/{criteria.length}
          </span>
        </div>
        <CriteriaInput
          criteria={criteria}
          scores={values.criteria}
          onChange={(next) => set("criteria", next)}
          disabled={pending}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <Field label="Nota geral (0-10)">
          <input
            type="number"
            inputMode="decimal"
            min={OVERALL_MIN}
            max={OVERALL_MAX}
            step={0.1}
            required
            className={`${nativeControlClass} font-mono text-lg`}
            value={overallText}
            disabled={pending}
            onChange={(e) => setOverallText(e.target.value)}
          />
        </Field>
        <Button
          type="button"
          variant="outline"
          disabled={pending || suggestion === null}
          onClick={() => suggestion !== null && setOverallText(String(suggestion))}
        >
          Usar sugestão {suggestion !== null ? `(${formatScore(suggestion)})` : ""}
        </Button>
      </div>

      <Field label="Comentário">
        <Textarea
          value={values.comment}
          disabled={pending}
          maxLength={2000}
          placeholder="Observações do avaliador"
          onChange={(e) => set("comment", e.target.value)}
        />
      </Field>

      {props.mode === "create" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Avaliador">
            <input
              type="text"
              className={nativeControlClass}
              value={values.evaluator}
              maxLength={80}
              disabled={pending}
              onChange={(e) => set("evaluator", e.target.value)}
            />
          </Field>
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-brand"
              checked={values.isSecond}
              disabled={pending}
              onChange={(e) => set("isSecond", e.target.checked)}
            />
            É segunda avaliação
          </label>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
        <Button type="button" variant="ghost" disabled={pending} onClick={() => router.back()}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pending}>
          {props.mode === "create" ? "Salvar avaliação" : "Salvar alterações"}
        </Button>
      </div>
    </form>
  );
}
