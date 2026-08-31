"use client";

import { useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createSessionAction } from "@/server/actions/sessions";

export function SessionForm({ defaultDate }: { defaultDate: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await createSessionAction({
        name: String(fd.get("name") ?? ""),
        date: String(fd.get("date") ?? ""),
        startTime: String(fd.get("startTime") ?? ""),
        notes: String(fd.get("notes") ?? ""),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Sessão criada.");
      router.push(`/admin/peneira/sessoes/${res.data.id}?tab=checkin`);
    });
  }

  return (
    <form onSubmit={onSubmit} className="max-w-xl space-y-5 border-y border-line bg-bg-alt py-5 sm:px-5">
      <div>
        <div className="vl-eyebrow">Preparação</div>
        <p className="mt-1 text-sm text-text-dim">Os jogadores ativos entram automaticamente na sessão.</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="name">Nome</Label>
        <Input id="name" name="name" required minLength={2} placeholder="Sessão 1 — Goleiros e defesa" autoFocus />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="date">Data</Label>
          <Input id="date" name="date" type="date" required defaultValue={defaultDate} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="startTime">Hora de início</Label>
          <Input id="startTime" name="startTime" type="time" placeholder="20:00" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="notes">Notas internas</Label>
        <Textarea id="notes" name="notes" rows={3} placeholder="Servidor, lobby, quem organiza..." />
      </div>
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button type="button" variant="outline" onClick={() => router.back()} disabled={pending}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pending}>
          Criar sessão
        </Button>
      </div>
    </form>
  );
}
