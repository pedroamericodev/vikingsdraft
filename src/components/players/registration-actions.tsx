"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  canTransition,
  type RegistrationStatus,
} from "@/domain/statuses";
import { changeRegistrationStatusAction } from "@/server/actions/players";

type StatusAction = {
  key: string;
  label: string;
  target: RegistrationStatus;
  destructive?: boolean;
  needsReason?: boolean;
};

const STATUS_ACTIONS: StatusAction[] = [
  { key: "second", label: "2ª avaliação", target: "SECOND_EVALUATION" },
  { key: "reserve", label: "Reserva", target: "RESERVE" },
  { key: "reject", label: "Cortar", target: "REJECTED", destructive: true, needsReason: true },
  { key: "absent", label: "Ausente", target: "ABSENT", destructive: true },
  { key: "withdrawn", label: "Desistiu", target: "WITHDRAWN", destructive: true },
];

export function statusActionsFor(status: RegistrationStatus): StatusAction[] {
  return STATUS_ACTIONS.filter((a) => canTransition(status, a.target));
}

/* ------------------------------------------------------------------ */
/* Motivo (cortar)                                                     */
/* ------------------------------------------------------------------ */

function ReasonDialog({
  action,
  onCancel,
  onConfirm,
  pending,
}: {
  action: StatusAction | null;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
  pending: boolean;
}) {
  const [reason, setReason] = useState("");
  return (
    <Dialog open={action !== null} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="bg-bg-alt">
        <DialogHeader>
          <DialogTitle className="vl-title text-2xl">{action?.label}</DialogTitle>
          <DialogDescription>Motivo curto — vai para o histórico do jogador.</DialogDescription>
        </DialogHeader>
        <Input
          autoFocus
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="ex.: não compareceu às duas sessões"
          maxLength={300}
          onKeyDown={(e) => {
            if (e.key === "Enter" && reason.trim()) onConfirm(reason.trim());
          }}
        />
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={pending}>
            Cancelar
          </Button>
          <Button variant="destructive" onClick={() => onConfirm(reason.trim())} disabled={pending || !reason.trim()}>
            {action?.label}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Ações por inscrição                                                 */
/* ------------------------------------------------------------------ */

export function RegistrationActions({
  registrationId,
  status,
  variant = "menu",
}: {
  registrationId: string;
  status: RegistrationStatus;
  /** menu = botão "..." (tabela); buttons = botões visíveis (perfil). */
  variant?: "menu" | "buttons";
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [reasonFor, setReasonFor] = useState<StatusAction | null>(null);

  const actions = statusActionsFor(status);
  const evaluateHref = `/admin/avaliacoes/nova?registrationId=${registrationId}`;

  const run = (action: StatusAction, reason?: string) => {
    startTransition(async () => {
      const res = await changeRegistrationStatusAction(registrationId, action.target, reason);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setReasonFor(null);
      toast.success(`${action.label}: ok.`);
      router.refresh();
    });
  };

  const trigger = (action: StatusAction) => (action.needsReason ? setReasonFor(action) : run(action));

  const shared = (
    <>
      <ReasonDialog
        action={reasonFor}
        onCancel={() => setReasonFor(null)}
        onConfirm={(reason) => reasonFor && run(reasonFor, reason)}
        pending={pending}
      />
    </>
  );

  if (variant === "buttons") {
    return (
      <div className="flex flex-wrap gap-1.5">
        <Link href={evaluateHref} className={buttonVariants({ size: "sm", variant: "outline" })}>
          Avaliar
        </Link>
        {actions.map((a) => (
          <Button
            key={a.key}
            size="sm"
            variant={a.destructive ? "destructive" : "outline"}
            onClick={() => trigger(a)}
            disabled={pending}
          >
            {a.label}
          </Button>
        ))}
        {shared}
      </div>
    );
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon-xs" aria-label="Ações" disabled={pending} />}
        >
          <MoreHorizontal />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44 bg-bg-alt">
          <DropdownMenuItem render={<Link href={evaluateHref} />}>Avaliar</DropdownMenuItem>
          {actions.length > 0 ? <DropdownMenuSeparator /> : null}
          {actions.map((a) => (
            <DropdownMenuItem key={a.key} variant={a.destructive ? "destructive" : "default"} onClick={() => trigger(a)}>
              {a.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {shared}
    </>
  );
}
