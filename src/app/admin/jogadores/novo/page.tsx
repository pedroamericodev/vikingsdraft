import { PageHeader } from "@/components/admin/page-header";
import { NoEventState } from "@/components/admin/no-event-state";
import { PlayerForm } from "@/components/players/player-form";
import { EMPTY_PLAYER_FORM } from "@/domain/player-input";
import { getCurrentEvent } from "@/server/services/events";

export const metadata = { title: "Novo jogador" };

export default async function NewPlayerPage() {
  const event = await getCurrentEvent();
  if (!event) return <NoEventState />;

  return (
    <>
      <PageHeader eyebrow={event.name} title="Novo jogador" description="Mínimo: nickname, Discord e posição primária." />
      <PlayerForm mode="create" defaultValues={EMPTY_PLAYER_FORM} />
    </>
  );
}
