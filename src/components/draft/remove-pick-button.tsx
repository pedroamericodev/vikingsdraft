"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { UserMinus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { removeConfirmedPickAction } from "@/server/actions/draft";
import { InvalidateDialog } from "./invalidate-dialog";

export function RemovePickButton({ pickId, nickname, teamName }: { pickId: string; nickname: string; teamName: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        size="icon-xs"
        variant="ghost"
        className="text-text-faint opacity-0 transition-opacity group-hover:opacity-100 hover:text-danger focus-visible:opacity-100"
        title={`Remover ${nickname} do time`}
        onClick={() => setOpen(true)}
      >
        <UserMinus aria-hidden />
      </Button>
      <InvalidateDialog
        open={open}
        onOpenChange={setOpen}
        title="Remover jogador do time"
        description={`${nickname} sai de ${teamName} e volta ao pool. A vaga fica em aberto para o próximo sorteio do time.`}
        confirmLabel="Remover"
        allowRemoveFromPool={false}
        pending={pending}
        onSubmit={(value) =>
          startTransition(async () => {
            const res = await removeConfirmedPickAction(pickId, { reason: value.reason, note: value.note });
            if (!res.ok) toast.error(res.error);
            else {
              toast.success("Jogador removido do time.");
              setOpen(false);
            }
            router.refresh();
          })
        }
      />
    </>
  );
}
