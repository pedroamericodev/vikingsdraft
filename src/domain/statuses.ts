import { z } from "zod";

/* ------------------------------------------------------------------ */
/* Evento                                                              */
/* ------------------------------------------------------------------ */

export const EVENT_STATUSES = [
  "DRAFT",
  "REGISTRATION_OPEN",
  "REGISTRATION_CLOSED",
  "TRYOUT_RUNNING",
  "TRYOUT_FINISHED",
  "DRAFT_RUNNING",
  "FINISHED",
  "ARCHIVED",
] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];
export const eventStatusSchema = z.enum(EVENT_STATUSES);

export const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  DRAFT: "Rascunho",
  REGISTRATION_OPEN: "Inscrições abertas",
  REGISTRATION_CLOSED: "Inscrições encerradas",
  TRYOUT_RUNNING: "Peneira em andamento",
  TRYOUT_FINISHED: "Peneira encerrada",
  DRAFT_RUNNING: "Draft em andamento",
  FINISHED: "Finalizado",
  ARCHIVED: "Arquivado",
};

/* ------------------------------------------------------------------ */
/* Inscrição                                                           */
/* ------------------------------------------------------------------ */

export const REGISTRATION_STATUSES = [
  "REGISTERED",
  "CONFIRMED",
  "TRYOUT_PENDING",
  "TRYOUT_ACTIVE",
  "EVALUATED",
  "SECOND_EVALUATION",
  "DRAFT_ELIGIBLE",
  "RESERVE",
  "REJECTED",
  "ABSENT",
  "WITHDRAWN",
] as const;
export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];
export const registrationStatusSchema = z.enum(REGISTRATION_STATUSES);

export const REGISTRATION_STATUS_LABELS: Record<RegistrationStatus, string> = {
  REGISTERED: "Inscrito",
  CONFIRMED: "Confirmado",
  TRYOUT_PENDING: "Aguardando peneira",
  TRYOUT_ACTIVE: "Em peneira",
  EVALUATED: "Avaliado",
  SECOND_EVALUATION: "2ª avaliação",
  // Mantido para registros históricos. Não é mais uma etapa que pode ser aplicada.
  DRAFT_ELIGIBLE: "Apto ao Draft (legado)",
  RESERVE: "Reserva",
  REJECTED: "Cortado",
  ABSENT: "Ausente",
  WITHDRAWN: "Desistiu",
};

/** Tom visual do badge; o componente decide as classes. */
export const REGISTRATION_STATUS_TONE: Record<
  RegistrationStatus,
  "neutral" | "info" | "ok" | "warn" | "danger"
> = {
  REGISTERED: "neutral",
  CONFIRMED: "info",
  TRYOUT_PENDING: "neutral",
  TRYOUT_ACTIVE: "info",
  EVALUATED: "info",
  SECOND_EVALUATION: "warn",
  DRAFT_ELIGIBLE: "ok",
  RESERVE: "warn",
  REJECTED: "danger",
  ABSENT: "danger",
  WITHDRAWN: "danger",
};

/** Status "fora do processo": não convocar, não sugerir, não sortear. */
export const INACTIVE_REGISTRATION_STATUSES: readonly RegistrationStatus[] = [
  "REJECTED",
  "ABSENT",
  "WITHDRAWN",
];

/**
 * Status preservado exclusivamente para leitura de registros e auditorias
 * anteriores. Jogadores ativos entram no pool do Draft automaticamente,
 * portanto este status não pode ser aplicado em novas transições.
 */
export const LEGACY_REGISTRATION_STATUSES = ["DRAFT_ELIGIBLE"] as const satisfies readonly RegistrationStatus[];

/** Status que podem aparecer em ações e filtros da operação atual. */
export const CURRENT_REGISTRATION_STATUSES = REGISTRATION_STATUSES.filter(
  (status): status is Exclude<RegistrationStatus, (typeof LEGACY_REGISTRATION_STATUSES)[number]> =>
    !(LEGACY_REGISTRATION_STATUSES as readonly RegistrationStatus[]).includes(status),
);

export function isLegacyRegistrationStatus(status: RegistrationStatus): boolean {
  return (LEGACY_REGISTRATION_STATUSES as readonly RegistrationStatus[]).includes(status);
}

/**
 * Transições permitidas. Regra centralizada: quem muda status passa por
 * changeRegistrationStatus (src/server/services/registration-status.ts).
 * "*" na chave = de qualquer status. Reativar um cortado/ausente é permitido
 * (volta para CONFIRMED) porque na peneira real isso acontece.
 */
export const REGISTRATION_TRANSITIONS: Record<RegistrationStatus, readonly RegistrationStatus[]> = {
  // EVALUATED direto de REGISTERED/CONFIRMED: avaliação registrada sem convocação formal.
  REGISTERED: ["CONFIRMED", "TRYOUT_PENDING", "EVALUATED", "WITHDRAWN", "REJECTED", "ABSENT"],
  CONFIRMED: ["TRYOUT_PENDING", "TRYOUT_ACTIVE", "EVALUATED", "WITHDRAWN", "REJECTED", "ABSENT"],
  TRYOUT_PENDING: ["TRYOUT_ACTIVE", "EVALUATED", "WITHDRAWN", "REJECTED", "ABSENT"],
  TRYOUT_ACTIVE: ["EVALUATED", "SECOND_EVALUATION", "WITHDRAWN", "REJECTED", "ABSENT"],
  // ABSENT em qualquer etapa ativa: quem some no meio da peneira ou no Draft sai do processo.
  EVALUATED: ["SECOND_EVALUATION", "RESERVE", "REJECTED", "WITHDRAWN", "ABSENT", "TRYOUT_ACTIVE"],
  SECOND_EVALUATION: ["EVALUATED", "RESERVE", "REJECTED", "WITHDRAWN", "ABSENT", "TRYOUT_ACTIVE"],
  // Registros antigos seguem operáveis, mas não há transição de entrada.
  DRAFT_ELIGIBLE: ["EVALUATED", "SECOND_EVALUATION", "RESERVE", "REJECTED", "WITHDRAWN", "ABSENT", "TRYOUT_ACTIVE"],
  RESERVE: ["EVALUATED", "SECOND_EVALUATION", "REJECTED", "WITHDRAWN", "ABSENT"],
  REJECTED: ["CONFIRMED"],
  ABSENT: ["CONFIRMED"],
  WITHDRAWN: ["CONFIRMED"],
};

export function canTransition(from: RegistrationStatus, to: RegistrationStatus): boolean {
  if (from === to) return false;
  return REGISTRATION_TRANSITIONS[from].includes(to);
}

/* ------------------------------------------------------------------ */
/* Sessão / presença                                                   */
/* ------------------------------------------------------------------ */

export const SESSION_STATUSES = ["PLANNED", "CHECK_IN", "RUNNING", "FINISHED", "CANCELLED"] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];
export const sessionStatusSchema = z.enum(SESSION_STATUSES);
export const SESSION_STATUS_LABELS: Record<SessionStatus, string> = {
  PLANNED: "Planejada",
  CHECK_IN: "Check-in",
  RUNNING: "Em andamento",
  FINISHED: "Encerrada",
  CANCELLED: "Cancelada",
};

export const ATTENDANCE = ["PENDING", "PRESENT", "ABSENT"] as const;
export type Attendance = (typeof ATTENDANCE)[number];
export const attendanceSchema = z.enum(ATTENDANCE);
export const ATTENDANCE_LABELS: Record<Attendance, string> = {
  PENDING: "Pendente",
  PRESENT: "Presente",
  ABSENT: "Ausente",
};

export const MATCH_TEAMS = ["A", "B"] as const;
export type MatchTeam = (typeof MATCH_TEAMS)[number];
export const matchTeamSchema = z.enum(MATCH_TEAMS);

/* ------------------------------------------------------------------ */
/* Draft                                                               */
/* ------------------------------------------------------------------ */

export const DRAFT_STATUSES = ["SETUP", "READY", "LIVE", "PAUSED", "FINISHED"] as const;
export type DraftStatus = (typeof DRAFT_STATUSES)[number];
export const draftStatusSchema = z.enum(DRAFT_STATUSES);
export const DRAFT_STATUS_LABELS: Record<DraftStatus, string> = {
  SETUP: "Configuração",
  READY: "Pronto",
  LIVE: "Ao vivo",
  PAUSED: "Pausado",
  FINISHED: "Finalizado",
};

export const DRAFT_MODES = ["RANDOM", "BALANCED"] as const;
export type DraftMode = (typeof DRAFT_MODES)[number];
export const draftModeSchema = z.enum(DRAFT_MODES);
export const DRAFT_MODE_LABELS: Record<DraftMode, string> = {
  RANDOM: "Aleatório",
  BALANCED: "Balanceado por posição",
};

export const DRAFT_PICK_STATUSES = ["PENDING", "CONFIRMED", "INVALIDATED"] as const;
export type DraftPickStatus = (typeof DRAFT_PICK_STATUSES)[number];

export const DRAFT_EVENT_TYPES = [
  "DRAFT_CREATED",
  "ORDER_DRAWN",
  "DRAFT_STARTED",
  "PLAYER_DRAWN",
  "PLAYER_ASSIGNED",
  "DRAW_INVALIDATED",
  "PLAYER_REMOVED",
  "TEAMS_AUTO_DRAWN",
  "DRAFT_PAUSED",
  "DRAFT_RESUMED",
  "DRAFT_FINISHED",
] as const;
export type DraftEventType = (typeof DRAFT_EVENT_TYPES)[number];

export const INVALIDATION_REASONS = [
  "AUSENTE",
  "DESISTIU",
  "CADASTRO_INCORRETO",
  "DECISAO_ADMINISTRATIVA",
  "OUTRO",
] as const;
export type InvalidationReason = (typeof INVALIDATION_REASONS)[number];
export const invalidationReasonSchema = z.enum(INVALIDATION_REASONS);
export const INVALIDATION_REASON_LABELS: Record<InvalidationReason, string> = {
  AUSENTE: "Ausente",
  DESISTIU: "Desistiu",
  CADASTRO_INCORRETO: "Cadastro incorreto",
  DECISAO_ADMINISTRATIVA: "Decisão administrativa",
  OUTRO: "Outro",
};

/* ------------------------------------------------------------------ */
/* Cadastro                                                            */
/* ------------------------------------------------------------------ */

export const PLATFORMS = ["PS5", "PS4", "XBOX", "PC"] as const;
export type Platform = (typeof PLATFORMS)[number];
export const platformSchema = z.enum(PLATFORMS);

export const FEET = ["RIGHT", "LEFT", "BOTH"] as const;
export type Foot = (typeof FEET)[number];
export const footSchema = z.enum(FEET);
export const FOOT_LABELS: Record<Foot, string> = {
  RIGHT: "Destro",
  LEFT: "Canhoto",
  BOTH: "Ambidestro",
};

export const REGISTRATION_SOURCES = ["FORM", "IMPORT", "ADMIN", "WHATSAPP", "OTHER"] as const;
export type RegistrationSource = (typeof REGISTRATION_SOURCES)[number];
export const registrationSourceSchema = z.enum(REGISTRATION_SOURCES);
export const REGISTRATION_SOURCE_LABELS: Record<RegistrationSource, string> = {
  FORM: "Formulário",
  IMPORT: "Importação",
  ADMIN: "Admin",
  WHATSAPP: "WhatsApp",
  OTHER: "Outro",
};
