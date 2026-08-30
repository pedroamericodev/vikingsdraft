import { PageHeader } from "@/components/admin/page-header";
import { NoEventState } from "@/components/admin/no-event-state";
import { SessionForm } from "@/components/tryout/session-form";
import { getCurrentEvent } from "@/server/services/events";

export default async function NovaSessaoPage() {
  const event = await getCurrentEvent();
  if (!event) return <NoEventState />;
  const defaultDate = new Date().toISOString().slice(0, 10);
  return (
    <div>
      <PageHeader eyebrow={event.name} title="Nova sessão" description="Uma sessão é um encontro de peneira: data, convocados, presença e partidas de teste." />
      <SessionForm defaultDate={defaultDate} />
    </div>
  );
}
