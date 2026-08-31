"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createDraftAction } from "@/server/actions/draft";

export function NewDraftForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState("");

  return (
    <form
      className="max-w-md space-y-4 border border-line bg-bg-alt p-5"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await createDraftAction({
            name,
            mode: "BALANCED",
            targetPerTeam: 11,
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
      <p className="text-xs text-text-faint">
        A formação e a quantidade de times são configuradas na próxima tela. O sorteio sempre respeita as
        posições.
      </p>
      <Button type="submit" disabled={pending || name.trim().length < 2}>
        Criar draft
      </Button>
    </form>
  );
}
