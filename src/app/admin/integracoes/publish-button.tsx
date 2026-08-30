"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { publishDraftResultAction } from "@/server/actions/integration";

export function PublishButton({ draftId, draftName }: { draftId: string; draftName: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      size="sm"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const res = await publishDraftResultAction(draftId);
          if (!res.ok) {
            toast.error(res.error);
            return;
          }
          toast.success(`"${draftName}" disponibilizado para o ProClubsFC.`);
          router.refresh();
        })
      }
    >
      {pending ? "Publicando..." : "Disponibilizar para ProClubsFC"}
    </Button>
  );
}
