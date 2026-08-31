"use client";

import { useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createMatchAction } from "@/server/actions/matches";

export function MatchCreateForm({ sessionId, nextNumber, disabled }: { sessionId: string; nextNumber: number; disabled: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    startTransition(async () => {
      const res = await createMatchAction(sessionId, {
        name: String(fd.get("name") ?? ""),
        teamAName: String(fd.get("teamAName") ?? ""),
        teamBName: String(fd.get("teamBName") ?? ""),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      form.reset();
      router.push(`/admin/peneira/sessoes/${sessionId}?tab=partidas&match=${res.data.id}`);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-2 border-y border-line bg-bg-alt py-3 sm:px-3">
      <div className="vl-eyebrow">Nova partida</div>
      <Input name="name" placeholder={`Partida ${nextNumber}`} maxLength={80} aria-label="Nome da partida" />
      <div className="grid grid-cols-2 gap-2">
        <Input name="teamAName" placeholder="Time A" maxLength={40} aria-label="Nome do time A" />
        <Input name="teamBName" placeholder="Time B" maxLength={40} aria-label="Nome do time B" />
      </div>
      <Button type="submit" size="sm" className="w-full" disabled={pending || disabled}>
        Criar partida
      </Button>
    </form>
  );
}
