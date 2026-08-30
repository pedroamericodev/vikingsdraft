import { PageHeader } from "@/components/admin/page-header";
import { NoEventState } from "@/components/admin/no-event-state";
import { getCurrentEvent } from "@/server/services/events";

// Placeholder: o dashboard operacional substitui este arquivo.
export default async function AdminHome() {
  const event = await getCurrentEvent();
  if (!event) return <NoEventState />;
  return <PageHeader eyebrow={event.name} title="Painel" />;
}
