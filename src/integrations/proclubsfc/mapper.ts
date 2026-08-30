import { positionSchema } from "@/domain/positions";
import { toCsv } from "@/domain/export-csv";
import {
  DRAFT_CSV_COLUMNS,
  PROCLUBSFC_API_VERSION,
  type ProClubsFCDraftResultV1,
  type ProClubsFCTeamV1,
} from "./types";

/**
 * Shape mínimo que o mapper precisa — é o resultado da query em service.ts,
 * mas declarado aqui para o mapper continuar puro e testável sem banco.
 * Os picks já devem vir filtrados (CONFIRMED) e ordenados por pickNumber.
 */
export type DraftResultSource = {
  publicId: string;
  name: string;
  finishedAt: Date | null;
  event: { publicId: string; name: string; slug: string };
  teams: Array<{
    publicId: string;
    name: string;
    shortName: string | null;
    captain: string | null;
    draftOrder: number | null;
    createdAt: Date;
    picks: Array<{
      pickNumber: number;
      registration: {
        primaryPosition: string;
        secondaryPosition: string | null;
        tertiaryPosition: string | null;
        player: {
          publicId: string;
          name: string | null;
          nickname: string;
          eaId: string | null;
          platform: string | null;
        };
      };
    }>;
  }>;
};

const nullablePosition = positionSchema.nullable();

function byDraftOrder(a: { draftOrder: number | null; createdAt: Date }, b: typeof a): number {
  if (a.draftOrder === null && b.draftOrder === null) return a.createdAt.getTime() - b.createdAt.getTime();
  if (a.draftOrder === null) return 1;
  if (b.draftOrder === null) return -1;
  return a.draftOrder - b.draftOrder;
}

export function draftResultToProClubsFC(draft: DraftResultSource, now = new Date()): ProClubsFCDraftResultV1 {
  const teams: ProClubsFCTeamV1[] = [...draft.teams].sort(byDraftOrder).map((team) => ({
    id: team.publicId,
    name: team.name,
    shortName: team.shortName,
    draftOrder: team.draftOrder,
    captain: team.captain,
    players: [...team.picks]
      .sort((a, b) => a.pickNumber - b.pickNumber)
      .map(({ registration }) => ({
        id: registration.player.publicId,
        externalId: registration.player.publicId,
        name: registration.player.name,
        nickname: registration.player.nickname,
        eaId: registration.player.eaId,
        platform: registration.player.platform,
        positions: {
          primary: positionSchema.parse(registration.primaryPosition),
          secondary: nullablePosition.parse(registration.secondaryPosition),
          tertiary: nullablePosition.parse(registration.tertiaryPosition),
        },
      })),
  }));

  return {
    version: PROCLUBSFC_API_VERSION,
    eventId: draft.event.publicId,
    eventName: draft.event.name,
    eventSlug: draft.event.slug,
    draftId: draft.publicId,
    draftName: draft.name,
    status: "FINISHED",
    completedAt: draft.finishedAt ? draft.finishedAt.toISOString() : null,
    generatedAt: now.toISOString(),
    teams,
  };
}

/** Uma linha por jogador; times sem jogador não geram linha. */
export function draftResultToCsv(payload: ProClubsFCDraftResultV1): string {
  const rows = payload.teams.flatMap((team) =>
    team.players.map((p) => [
      team.name,
      team.shortName,
      team.draftOrder,
      p.id,
      p.nickname,
      p.name,
      p.eaId,
      p.platform,
      p.positions.primary,
      p.positions.secondary,
      p.positions.tertiary,
    ]),
  );
  return toCsv(DRAFT_CSV_COLUMNS, rows);
}
