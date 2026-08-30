import { cn } from "@/lib/utils";
import {
  ATTENDANCE_LABELS,
  DRAFT_STATUS_LABELS,
  REGISTRATION_STATUS_LABELS,
  REGISTRATION_STATUS_TONE,
  SESSION_STATUS_LABELS,
  type Attendance,
  type DraftStatus,
  type RegistrationStatus,
  type SessionStatus,
} from "@/domain/statuses";

type Tone = "neutral" | "info" | "ok" | "warn" | "danger";

const TONE_CLASS: Record<Tone, string> = {
  neutral: "border-line-strong text-text-dim",
  info: "border-brand/50 text-brand-soft",
  ok: "border-ok/50 text-ok",
  warn: "border-warn/50 text-warn",
  danger: "border-danger/50 text-danger",
};

export function ToneBadge({ tone, children, className }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center border px-1.5 text-[10px] font-semibold tracking-[0.12em] whitespace-nowrap uppercase",
        TONE_CLASS[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function RegistrationStatusBadge({ status, className }: { status: RegistrationStatus; className?: string }) {
  return (
    <ToneBadge tone={REGISTRATION_STATUS_TONE[status]} className={className}>
      {REGISTRATION_STATUS_LABELS[status]}
    </ToneBadge>
  );
}

const SESSION_TONE: Record<SessionStatus, Tone> = {
  PLANNED: "neutral",
  CHECK_IN: "warn",
  RUNNING: "info",
  FINISHED: "ok",
  CANCELLED: "danger",
};

export function SessionStatusBadge({ status }: { status: SessionStatus }) {
  return <ToneBadge tone={SESSION_TONE[status]}>{SESSION_STATUS_LABELS[status]}</ToneBadge>;
}

const ATTENDANCE_TONE: Record<Attendance, Tone> = { PENDING: "neutral", PRESENT: "ok", ABSENT: "danger" };

export function AttendanceBadge({ attendance }: { attendance: Attendance }) {
  return <ToneBadge tone={ATTENDANCE_TONE[attendance]}>{ATTENDANCE_LABELS[attendance]}</ToneBadge>;
}

const DRAFT_TONE: Record<DraftStatus, Tone> = {
  SETUP: "neutral",
  READY: "info",
  LIVE: "ok",
  PAUSED: "warn",
  FINISHED: "neutral",
};

export function DraftStatusBadge({ status }: { status: DraftStatus }) {
  return <ToneBadge tone={DRAFT_TONE[status]}>{DRAFT_STATUS_LABELS[status]}</ToneBadge>;
}
