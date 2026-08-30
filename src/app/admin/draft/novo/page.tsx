import { PageHeader } from "@/components/admin/page-header";
import { NoEventState } from "@/components/admin/no-event-state";
import { NewDraftForm } from "@/components/draft/new-draft-form";
import { getCurrentEvent } from "@/server/services/events";

export const metadata = { title: "Novo draft" };

export default async function NewDraftPage() {
  const event = await getCurrentEvent();
  if (!event) return <NoEventState />;
  return (
    <>
      <PageHeader eyebrow={event.name} title="Novo draft" />
      <NewDraftForm />
    </>
  );
}
