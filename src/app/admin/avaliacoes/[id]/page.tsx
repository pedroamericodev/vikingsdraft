import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/page-header";
import { NoEventState } from "@/components/admin/no-event-state";
import { PlayerHeader } from "@/components/evaluations/player-header";
import { EvaluationForm } from "@/components/evaluations/evaluation-form";
import { EvaluationHistory } from "@/components/evaluations/evaluation-history";
import { DeleteEvaluationDialog } from "@/components/evaluations/delete-evaluation-dialog";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentEvent } from "@/server/services/events";
import { getEvaluation, listRegistrationEvaluations } from "@/server/services/evaluations";
import { summarizeEvaluations } from "@/domain/evaluation";
import { formatDateTime } from "@/domain/format";

export default async function EvaluationDetailPage({ params }: PageProps<"/admin/avaliacoes/[id]">) {
  const event = await getCurrentEvent();
  if (!event) return <NoEventState />;

  const { id } = await params;
  const evaluation = await getEvaluation(id);
  if (!evaluation || evaluation.registration.eventId !== event.id) notFound();

  const history = await listRegistrationEvaluations(evaluation.registrationId);
  const registration = { ...evaluation.registration, nickname: evaluation.player.nickname, name: evaluation.player.name };

  const meta: [string, string][] = [
    ["Data", formatDateTime(evaluation.createdAt)],
    ["Sessão", evaluation.sessionName ?? "—"],
    ["Partida", evaluation.matchName ?? (evaluation.matchId ? "Partida" : "—")],
    ["Avaliador", evaluation.evaluator ?? "—"],
    ["Tipo", evaluation.isSecond ? "2ª avaliação" : "Avaliação"],
  ];

  return (
    <>
      <PageHeader
        eyebrow={event.name}
        title="Avaliação"
        actions={
          <>
            <Link href="/admin/avaliacoes" className={buttonVariants({ variant: "ghost" })}>
              Voltar
            </Link>
            {!evaluation.deletedAt ? (
              <DeleteEvaluationDialog evaluationId={evaluation.id} redirectTo={`/admin/jogadores/${evaluation.registrationId}`} />
            ) : null}
          </>
        }
      />

      {evaluation.deletedAt ? (
        <div className="mb-4 border border-danger/50 bg-danger/10 px-3 py-2 text-sm text-danger">
          Avaliação excluída em {formatDateTime(evaluation.deletedAt)}. Não entra em médias nem no ranking; fica só como registro.
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          <PlayerHeader registration={registration} summary={summarizeEvaluations(history)} />

          <dl className="mb-6 grid grid-cols-2 gap-x-4 gap-y-2 border border-line bg-bg-alt p-4 text-sm sm:grid-cols-5">
            {meta.map(([k, v]) => (
              <div key={k}>
                <dt className="vl-eyebrow">{k}</dt>
                <dd className="mt-1 truncate">{v}</dd>
              </div>
            ))}
          </dl>

          {evaluation.deletedAt ? (
            <div className="border border-line p-4 text-sm">
              <div className="vl-eyebrow mb-2">Critérios registrados</div>
              <pre className="font-mono text-xs text-text-dim">{JSON.stringify(evaluation.criteria, null, 2)}</pre>
              <div className="mt-3">
                Nota <span className="font-mono text-base font-semibold text-brand-soft">{evaluation.overall.toFixed(1)}</span>
              </div>
              {evaluation.comment ? <p className="mt-2 text-text-dim">{evaluation.comment}</p> : null}
            </div>
          ) : (
            <EvaluationForm
              mode="edit"
              evaluationId={evaluation.id}
              registrationId={evaluation.registrationId}
              sessions={[]}
              redirectTo={`/admin/avaliacoes/${evaluation.id}`}
              initial={{
                sessionId: evaluation.sessionId,
                matchId: evaluation.matchId,
                positionPlayed: evaluation.positionPlayed ?? evaluation.registration.primaryPosition,
                criteria: evaluation.criteria,
                overall: evaluation.overall,
                comment: evaluation.comment ?? "",
                evaluator: evaluation.evaluator ?? "",
                isSecond: evaluation.isSecond,
              }}
            />
          )}
        </div>
        <aside>
          <div className="vl-eyebrow mb-2">Histórico do jogador</div>
          <EvaluationHistory evaluations={history} />
        </aside>
      </div>
    </>
  );
}
