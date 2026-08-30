"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { deleteEvaluationAction } from "@/server/actions/evaluations";

/** Soft delete com motivo obrigatório; o registro continua no histórico/auditoria. */
export function DeleteEvaluationDialog({ evaluationId, redirectTo }: { evaluationId: string; redirectTo: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const res = await deleteEvaluationAction({ id: evaluationId, reason });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Avaliação excluída.");
      setOpen(false);
      router.push(redirectTo);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="destructive" />}>Excluir</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="vl-title text-2xl">Excluir avaliação</DialogTitle>
          <DialogDescription>
            A avaliação sai das médias e listas, mas fica registrada na auditoria. Informe o motivo.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          autoFocus
          value={reason}
          disabled={pending}
          maxLength={300}
          placeholder="Ex.: lançada no jogador errado"
          onChange={(e) => setReason(e.target.value)}
        />
        <DialogFooter>
          <Button variant="ghost" disabled={pending} onClick={() => setOpen(false)}>
            Cancelar
          </Button>
          <Button variant="destructive" disabled={pending || reason.trim().length < 3} onClick={confirm}>
            Confirmar exclusão
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
