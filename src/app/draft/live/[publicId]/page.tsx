import { notFound } from "next/navigation";
import { LiveBoard, type LivePick, type LiveState } from "@/components/draft/live-board";
import { getDraftBoardByPublicId, type BoardPick } from "@/server/services/draft";

export const dynamic = "force-dynamic";
export const metadata = { title: "Draft Live" };

function toLivePick(p: BoardPick): LivePick {
  return {
    pickId: p.pickId,
    nickname: p.nickname,
    // Tela pública sem auth: só o nickname sai; nome completo fica no painel.
    name: null,
    positions: p.positions,
    assignedPosition: p.assignedPosition,
    teamName: p.teamName,
    pickNumber: p.pickNumber,
    round: p.round,
    status: p.status,
  };
}

export default async function DraftLivePage({ params }: PageProps<"/draft/live/[publicId]">) {
  const { publicId } = await params;
  const board = await getDraftBoardByPublicId(publicId);
  if (!board) notFound();

  const featured = board.pendingPick ?? board.lastConfirmedPick;
  const state: LiveState = {
    name: board.draft.name,
    status: board.draft.status,
    mode: board.draft.mode,
    round: board.draft.round,
    targetPerTeam: board.draft.targetPerTeam,
    currentTeam: board.currentTeam ? { id: board.currentTeam.id, name: board.currentTeam.name } : null,
    nextTeam: board.nextTeam ? { id: board.nextTeam.id, name: board.nextTeam.name } : null,
    featured: featured ? toLivePick(featured) : null,
    lastConfirmed: board.lastConfirmedPick ? toLivePick(board.lastConfirmedPick) : null,
    pool: { total: board.pool.total, byPosition: board.pool.byPosition },
    teams: board.teams.map((t) => ({
      id: t.id,
      name: t.name,
      shortName: t.shortName,
      draftOrder: t.draftOrder,
      confirmedCount: t.confirmedCount,
      players: t.players.map((p) => ({
        pickId: p.pickId,
        nickname: p.nickname,
        positions: p.positions,
        assignedPosition: p.assignedPosition,
      })),
    })),
  };

  return <LiveBoard state={state} />;
}
