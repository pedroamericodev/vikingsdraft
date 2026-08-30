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
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatDate } from "@/domain/format";
import {
  canTransition,
  INACTIVE_REGISTRATION_STATUSES,
  SESSION_STATUS_LABELS,
  type RegistrationStatus,
  type SessionStatus,
} from "@/domain/statuses";
import { callUpAction, changeRegistrationStatusAction } from "@/server/actions/players";

export type OpenSession = { id: string; name: string; date: Date; status: string };

type StatusAction = {
  key: string;
  label: string;
  target: RegistrationStatus;
  destructive?: boolean;
  needsReason?: boolean;
};

const STATUS_ACTIONS: StatusAction[] = [
  { key: "confirm", label: "Confirmar", target: "CONFIRMED" },
  { key: "second", label: "2ª avaliação", target: "SECOND_EVALUATION" },
  { key: "eligible", label: "Aprovar Draft", target: "DRAFT_ELIGIBLE" },
  { key: "reserve", label: "Reserva", target: "RESERVE" },
  { key: "reject", label: "Cortar", target: "REJECTED", destructive: true, needsReason: true },
  { key: "absent", label: "Ausente", target: "ABSENT", destructive: true },
  { key: "withdrawn", label: "Desistiu", target: "WITHDRAWN", destructive: true },
];

export function statusActionsFor(status: RegistrationStatus): StatusAction[] {
  return STATUS_ACTIONS.filter((a) => canTransition(status, a.target));
}

export function canCallUp(status: RegistrationStatus): boolean {
  return !INACTIVE_REGISTRATION_STATUSES.includes(status);
}

/* ------------------------------------------------------------------ */
/* Convocação                                                          */
/* ------------------------------------------------------------------ */

export function CallUpSheet({
  open,
  onOpenChange,
  registrationIds,
  sessions,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  registrationIds: string[];
  sessions: OpenSession[];
  onDone?: () => void;
}) {
  const router = useRouter();
  const [sessionId, setSessionId] = useState<string>(sessions[0]?.id ?? "");
  const [pending, startTransition] = useTransition();

  const submit = () => {
    if (!sessionId) return;
    startTransition(async () => {
      const res = await callUpAction(sessionId, registrationIds);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const { created, skipped } = res.data;
      if (created > 0) toast.success(`${created} convocado(s).`);
      if (skipped.length > 0) toast.warning(`${skipped.length} ignorado(s): ${skipped[0].reason}`);
      if (created === 0 && skipped.length === 0) toast.info("Já estavam convocados.");
      onOpenChange(false);
      onDone?.();
      router.refresh();
    });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="bg-bg-alt">
        <SheetHeader>
          <SheetTitle className="vl-title text-2xl">Convocar</SheetTitle>
          <SheetDescription>
            {registrationIds.length} inscrição(ões). Escolha a sessão aberta.
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-1 px-4">
          {sessions.length === 0 ? (
            <p className="text-sm text-text-dim">Nenhuma sessão aberta. Crie uma em Peneira.</p>
          ) : (
            sessions.map((s) => (
              <label
                key={s.id}
                className={cn(
                  "flex cursor-pointer items-center gap-3 border px-3 py-2 text-sm",
                  sessionId === s.id ? "border-brand bg-brand/10" : "border-line hover:bg-surface-hover",
                )}
              >
                <input
                  type="radio"
                  name="session"
                  value={s.id}
                  checked={sessionId === s.id}
                  onChange={() => setSessionId(s.id)}
                  className="accent-brand"
                />
                <span className="flex-1 font-semibold">{s.name}</span>
                <span className="text-xs text-text-dim">
                  {formatDate(s.date)} · {SESSION_STATUS_LABELS[s.status as SessionStatus] ?? s.status}
                </span>
              </label>
            ))
          )}
        </div>
        <SheetFooter className="flex-row justify-end">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={pending || !sessionId}>
            Convocar
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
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
  sessions,
  variant = "menu",
}: {
  registrationId: string;
  status: RegistrationStatus;
  sessions: OpenSession[];
  /** menu = botão "..." (tabela); buttons = botões visíveis (perfil). */
  variant?: "menu" | "buttons";
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [reasonFor, setReasonFor] = useState<StatusAction | null>(null);
  const [callUpOpen, setCallUpOpen] = useState(false);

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
      {callUpOpen ? (
        <CallUpSheet open={callUpOpen} onOpenChange={setCallUpOpen} registrationIds={[registrationId]} sessions={sessions} />
      ) : null}
    </>
  );

  if (variant === "buttons") {
    return (
      <div className="flex flex-wrap gap-1.5">
        {canCallUp(status) ? (
          <Button size="sm" variant="outline" onClick={() => setCallUpOpen(true)} disabled={pending}>
            Convocar
          </Button>
        ) : null}
        <Link href={evaluateHref} className={buttonVariants({ size: "sm", variant: "outline" })}>
          Avaliar
        </Link>
        {actions.map((a) => (
          <Button
            key={a.key}
            size="sm"
            variant={a.destructive ? "destructive" : a.target === "DRAFT_ELIGIBLE" ? "default" : "outline"}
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
          {canCallUp(status) ? <DropdownMenuItem onClick={() => setCallUpOpen(true)}>Convocar</DropdownMenuItem> : null}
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
