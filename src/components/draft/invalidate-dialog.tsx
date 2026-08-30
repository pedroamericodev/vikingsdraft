"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { INVALIDATION_REASON_LABELS, INVALIDATION_REASONS, type InvalidationReason } from "@/domain/statuses";
import { NativeSelect } from "./native-select";

export type InvalidateFormValue = { reason: InvalidationReason; note: string; removeFromPool: boolean };

/**
 * Motivo + nota + opcional "remover do processo". Reutilizado para invalidar
 * um sorteio pendente e para remover um confirmado do time (sem o checkbox).
 */
export function InvalidateDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  allowRemoveFromPool,
  pending,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel: string;
  allowRemoveFromPool: boolean;
  pending: boolean;
  onSubmit: (value: InvalidateFormValue) => void;
}) {
  const [reason, setReason] = useState<InvalidationReason>("AUSENTE");
  const [note, setNote] = useState("");
  const [removeFromPool, setRemoveFromPool] = useState(false);
  const canRemove = allowRemoveFromPool && (reason === "AUSENTE" || reason === "DESISTIU");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border border-line-strong bg-bg-alt">
        <DialogHeader>
          <DialogTitle className="vl-title text-xl">{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit({ reason, note, removeFromPool: canRemove && removeFromPool });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="inv-reason" className="vl-eyebrow">
              Motivo
            </Label>
            <NativeSelect id="inv-reason" value={reason} onChange={(e) => setReason(e.target.value as InvalidationReason)}>
              {INVALIDATION_REASONS.map((r) => (
                <option key={r} value={r}>
                  {INVALIDATION_REASON_LABELS[r]}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="inv-note" className="vl-eyebrow">
              Nota (opcional)
            </Label>
            <Textarea id="inv-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={3} />
          </div>
          {canRemove ? (
            <Label className="cursor-pointer text-sm font-normal text-text-muted">
              <Checkbox checked={removeFromPool} onCheckedChange={(v) => setRemoveFromPool(Boolean(v))} />
              Remover do processo (inscrição vira {reason === "DESISTIU" ? "Desistiu" : "Ausente"} e sai do pool)
            </Label>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancelar
            </Button>
            <Button type="submit" variant="destructive" disabled={pending}>
              {confirmLabel}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
