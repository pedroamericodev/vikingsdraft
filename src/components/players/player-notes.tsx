"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { addPlayerNoteAction } from "@/server/actions/players";

export function PlayerNoteForm({ registrationId }: { registrationId: string }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [pending, startTransition] = useTransition();

  const submit = () => {
    const body = text.trim();
    if (!body) return;
    startTransition(async () => {
      const res = await addPlayerNoteAction(registrationId, body);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setText("");
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Observação sobre o jogador"
        maxLength={2000}
        className="min-h-14"
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submit();
        }}
      />
      <div className="flex justify-end">
        <Button size="sm" onClick={submit} disabled={pending || !text.trim()}>
          Adicionar
        </Button>
      </div>
    </div>
  );
}
