"use client";

import { useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createEventAction } from "@/server/actions/events";

export function EventForm() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      ref={formRef}
      className="space-y-3 border border-line bg-bg-alt p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const str = (k: string) => String(fd.get(k) ?? "").trim();
        startTransition(async () => {
          const res = await createEventAction({
            name: str("name"),
            slug: str("slug") || undefined,
            description: str("description") || undefined,
            startDate: str("startDate") || undefined,
            endDate: str("endDate") || undefined,
          });
          if (!res.ok) {
            toast.error(res.error);
            return;
          }
          toast.success(`Evento "${res.data.name}" criado e selecionado.`);
          formRef.current?.reset();
          router.refresh();
        });
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="ev-name">Nome</Label>
        <Input id="ev-name" name="name" required minLength={3} placeholder="Peneira 2026.2" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ev-slug">
          Slug <span className="text-text-faint">(opcional, gerado do nome)</span>
        </Label>
        <Input id="ev-slug" name="slug" placeholder="peneira-2026-2" pattern="[a-z0-9-]*" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="ev-start">Início</Label>
          <Input id="ev-start" name="startDate" type="date" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ev-end">Fim</Label>
          <Input id="ev-end" name="endDate" type="date" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ev-desc">Descrição</Label>
        <Textarea id="ev-desc" name="description" rows={2} />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Criando..." : "Criar evento"}
      </Button>
    </form>
  );
}
