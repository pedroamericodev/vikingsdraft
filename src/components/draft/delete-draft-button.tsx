"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteDraftAction } from "@/server/actions/draft";

export function DeleteDraftButton({ draftId, draftName }: { draftId: string; draftName: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      className="ml-1 text-danger"
      title="Excluir draft"
      disabled={pending}
      onClick={() => {
        if (!window.confirm(`Excluir o draft "${draftName}" e todos os times, picks e eventos dele? Esta ação não pode ser desfeita.`)) {
          return;
        }
        startTransition(async () => {
          const result = await deleteDraftAction(draftId);
          if (!result.ok) {
            toast.error(result.error);
            return;
          }
          toast.success("Draft excluído.");
          router.refresh();
        });
      }}
    >
      <Trash2 aria-hidden />
    </Button>
  );
}
