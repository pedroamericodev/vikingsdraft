"use client";

import { cn } from "@/lib/utils";
import { CRITERION_MAX, CRITERION_MIN, type Criterion } from "@/domain/evaluation-criteria";
import type { CriteriaScores } from "@/domain/evaluation";

const SCALE = Array.from({ length: CRITERION_MAX - CRITERION_MIN + 1 }, (_, i) => CRITERION_MIN + i);

/** Um critério por linha, nota 1-5 em botões: rápido no celular à beira do campo. */
export function CriteriaInput({
  criteria,
  scores,
  onChange,
  disabled,
}: {
  criteria: Criterion[];
  scores: CriteriaScores;
  onChange: (next: CriteriaScores) => void;
  disabled?: boolean;
}) {
  return (
    <div className="divide-y divide-line border border-line">
      {criteria.map((c) => {
        const current = scores[c.key];
        return (
          <div key={c.key} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 sm:flex-nowrap">
            <span className="text-sm font-medium">{c.label}</span>
            <div role="radiogroup" aria-label={c.label} className="flex gap-1">
              {SCALE.map((n) => {
                const active = current === n;
                return (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={disabled}
                    onClick={() => onChange({ ...scores, [c.key]: n })}
                    className={cn(
                      "h-9 w-10 border font-mono text-sm font-semibold transition-colors disabled:opacity-50",
                      active
                        ? "border-brand bg-brand text-white"
                        : "border-line-strong bg-bg text-text-dim hover:border-white hover:text-text",
                    )}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
