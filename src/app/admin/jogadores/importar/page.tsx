import { PageHeader } from "@/components/admin/page-header";
import { NoEventState } from "@/components/admin/no-event-state";
import { ImportCsv } from "@/components/players/import-csv";
import { getCurrentEvent } from "@/server/services/events";

export const metadata = { title: "Importar jogadores" };

export default async function ImportPlayersPage() {
  const event = await getCurrentEvent();
  if (!event) return <NoEventState />;

  return (
    <>
      <PageHeader eyebrow={event.name} title="Importar CSV" description="Preview antes de gravar. Só linhas válidas entram." />
      <ImportCsv />
    </>
  );
}
