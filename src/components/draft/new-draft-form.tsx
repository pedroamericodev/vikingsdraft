"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DRAFT_MODE_LABELS, DRAFT_MODES, type DraftMode } from "@/domain/statuses";
import { createDraftAction } from "@/server/actions/draft";
import { NativeSelect } from "./native-select";

export function NewDraftForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [mode, setMode] = useState<DraftMode>("RANDOM");
  const [target, setTarget] = useState("11");

  return (
    <form
      className="max-w-md space-y-4 border border-line bg-bg-alt p-5"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await createDraftAction({
            name,
            mode,
            targetPerTeam: target ? Number(target) : null,
          });
          if (!res.ok) {
            toast.error(res.error);
            return;
          }
          toast.success("Draft criado.");
          router.push(`/admin/draft/${res.data.id}`);
        });
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="draft-name" className="vl-eyebrow">
          Nome
        </Label>
        <Input id="draft-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Draft 2026" required />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="draft-mode" className="vl-eyebrow">
            Modo
          </Label>
          <NativeSelect id="draft-mode" value={mode} onChange={(e) => setMode(e.target.value as DraftMode)}>
            {DRAFT_MODES.map((m) => (
              <option key={m} value={m}>
                {DRAFT_MODE_LABELS[m]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="draft-target" className="vl-eyebrow">
            Jogadores por time
          </Label>
          <Input
            id="draft-target"
            type="number"
            min={1}
            max={50}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder="sem limite"
          />
        </div>
      </div>
      <p className="text-xs text-text-faint">
        Times, composição por posição e ordem do sorteio são configurados na próxima tela.
      </p>
      <Button type="submit" disabled={pending || name.trim().length < 2}>
        Criar draft
      </Button>
    </form>
  );
}
