import type { Position } from "@/domain/positions";

/**
 * Contrato público v1 consumido pelo ProClubsFC (GET /api/v1/events/{eventId}/draft-result).
 *
 * Todo identificador exposto é o `publicId` (UUID) do modelo correspondente,
 * nunca o `id` interno (cuid). Mudança incompatível = nova versão (v2), não
 * alteração deste tipo.
 *
 * NUNCA incluir aqui: whatsapp, discord, notas do operador, avaliações
 * (criteria/overall/comment), status interno da inscrição, histórico de
 * status, motivos de invalidação, comentários ou ids internos. Ver
 * PROCLUBSFC_EXCLUDED_KEYS — o teste do mapper garante que nenhuma dessas
 * chaves aparece no payload serializado.
 */
export const PROCLUBSFC_API_VERSION = "1" as const;

export type ProClubsFCPositionsV1 = {
  primary: Position;
  secondary: Position | null;
  tertiary: Position | null;
};

export type ProClubsFCPlayerV1 = {
  /** Player.publicId */
  id: string;
  /** Igual a `id`; mantido por compatibilidade com o primeiro consumidor. */
  externalId: string;
  name: string | null;
  nickname: string;
  eaId: string | null;
  platform: string | null;
  positions: ProClubsFCPositionsV1;
};

export type ProClubsFCTeamV1 = {
  /** DraftTeam.publicId */
  id: string;
  name: string;
  shortName: string | null;
  draftOrder: number | null;
  captain: string | null;
  /** Só picks CONFIRMED, na ordem em que foram sorteados. */
  players: ProClubsFCPlayerV1[];
};

export type ProClubsFCDraftResultV1 = {
  version: typeof PROCLUBSFC_API_VERSION;
  /** TryoutEvent.publicId */
  eventId: string;
  eventName: string;
  eventSlug: string;
  /** Draft.publicId */
  draftId: string;
  draftName: string;
  /** Sempre "FINISHED": só drafts finalizados são expostos. */
  status: "FINISHED";
  /** ISO 8601 (UTC) ou null se o draft não registrou finishedAt. */
  completedAt: string | null;
  /** ISO 8601 (UTC) do momento em que o payload foi gerado. */
  generatedAt: string;
  /** Ordenados por draftOrder (nulos por último). */
  teams: ProClubsFCTeamV1[];
};

/** Chaves que jamais podem aparecer no payload, em qualquer nível. */
export const PROCLUBSFC_EXCLUDED_KEYS = [
  "whatsapp",
  "discord",
  "notes",
  "note",
  "overall",
  "criteria",
  "comment",
  "evaluations",
  "registrationStatus",
  "statusHistory",
  "invalidReason",
  "invalidNote",
  "playerId",
  "registrationId",
  "teamId",
  "birthDate",
  "city",
  "state",
] as const;

export type ProClubsFCExportFormat = "csv" | "json";

/** Colunas do CSV para o operador, na ordem. */
export const DRAFT_CSV_COLUMNS = [
  "team",
  "teamShortName",
  "draftOrder",
  "playerId",
  "nickname",
  "name",
  "eaId",
  "platform",
  "primaryPosition",
  "secondaryPosition",
  "tertiaryPosition",
] as const;
