import { PageHeader } from "@/components/admin/page-header";
import { NoEventState } from "@/components/admin/no-event-state";
import { EmptyState } from "@/components/admin/empty-state";
import { PlayerHeader } from "@/components/evaluations/player-header";
import { PlayerPickerList } from "@/components/evaluations/player-picker";
import { EvaluationForm } from "@/components/evaluations/evaluation-form";
import { EvaluationHistory } from "@/components/evaluations/evaluation-history";
import { getCurrentEvent } from "@/server/services/events";
import { getEvaluationFormContext, listRegistrationOptions } from "@/server/services/evaluations";
import { ADMIN_ACTOR } from "@/server/auth";
import { isPosition } from "@/domain/positions";

function first(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

export default async function NewEvaluationPage({ searchParams }: PageProps<"/admin/avaliacoes/nova">) {
  const event = await getCurrentEvent();
  if (!event) return <NoEventState />;

  const sp = await searchParams;
  const registrationId = first(sp.registrationId);
  const sessionId = first(sp.sessionId);
  const matchId = first(sp.matchId);
  const positionParam = first(sp.position);

  if (!registrationId) {
    const registrations = await listRegistrationOptions(event.id);
    const carry: Record<string, string> = {};
    if (sessionId) carry.sessionId = sessionId;
    if (matchId) carry.matchId = matchId;
    if (positionParam) carry.position = positionParam;
    return (
      <>
        <PageHeader eyebrow={event.name} title="Nova avaliação" description="Escolha o jogador." />
        <div className="max-w-xl">
          <PlayerPickerList registrations={registrations} extraParams={carry} />
        </div>
      </>
    );
  }

  const ctx = await getEvaluationFormContext(event.id, registrationId, { matchId: matchId || null });
  if (!ctx) {
    return (
      <>
        <PageHeader eyebrow={event.name} title="Nova avaliação" />
        <EmptyState title="Inscrição não encontrada" description="A inscrição não existe ou pertence a outro evento." />
      </>
    );
  }

  const initialSessionId = ctx.matchSessionId ?? (sessionId || null);
  const redirectTo =
    matchId && initialSessionId
      ? `/admin/peneira/sessoes/${initialSessionId}?tab=partidas&match=${matchId}`
      : `/admin/jogadores/${registrationId}`;

  return (
    <>
      <PageHeader eyebrow={event.name} title="Nova avaliação" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          <PlayerHeader registration={ctx.registration} summary={ctx.summary} />
          <EvaluationForm
            mode="create"
            registrationId={ctx.registration.id}
            sessions={ctx.sessions}
            redirectTo={redirectTo}
            initial={{
              sessionId: initialSessionId,
              matchId: matchId || null,
              positionPlayed: isPosition(positionParam) ? positionParam : ctx.defaultPosition,
              criteria: {},
              overall: null,
              comment: "",
              evaluator: ADMIN_ACTOR,
              isSecond: ctx.registration.status === "SECOND_EVALUATION",
            }}
          />
        </div>
        <aside>
          <div className="vl-eyebrow mb-2">Histórico</div>
          <EvaluationHistory evaluations={ctx.history} />
        </aside>
      </div>
    </>
  );
}
