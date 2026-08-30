import { headers } from "next/headers";
import { PageHeader } from "@/components/admin/page-header";
import { NoEventState } from "@/components/admin/no-event-state";
import { EmptyState } from "@/components/admin/empty-state";
import { ToneBadge } from "@/components/domain/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/domain/format";
import { getCurrentEvent } from "@/server/services/events";
import {
  integrationTokenStatus,
  listExports,
  listFinishedDrafts,
  PROCLUBSFC_TARGET,
  type IntegrationTokenStatus,
} from "@/integrations/proclubsfc/service";
import { PROCLUBSFC_API_VERSION } from "@/integrations/proclubsfc/types";
import { PublishButton } from "./publish-button";

const TOKEN_BADGE: Record<IntegrationTokenStatus, { tone: "ok" | "warn" | "danger"; label: string; hint: string }> = {
  ok: { tone: "ok", label: "Token configurado", hint: "INTEGRATION_API_TOKEN definido no ambiente." },
  weak: {
    tone: "warn",
    label: "Token fraco",
    hint: "INTEGRATION_API_TOKEN ainda é o valor de exemplo ou tem menos de 16 caracteres. Gere um novo: openssl rand -hex 32.",
  },
  missing: {
    tone: "danger",
    label: "Token não configurado",
    hint: "Sem INTEGRATION_API_TOKEN a API pública responde 401 para qualquer chamada.",
  },
};

async function resolveBaseUrl(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return "";
  const proto = h.get("x-forwarded-proto") ?? (/^(localhost|127\.0\.0\.1)/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}

export default async function IntegracoesPage({ searchParams }: PageProps<"/admin/integracoes">) {
  const event = await getCurrentEvent();
  if (!event) return <NoEventState />;

  const { draftId } = await searchParams;
  const highlightId = typeof draftId === "string" ? draftId : null;

  const [drafts, exports, baseUrl] = await Promise.all([
    listFinishedDrafts(event.id),
    listExports(event.id),
    resolveBaseUrl(),
  ]);
  const ordered = highlightId ? [...drafts].sort((a, b) => Number(b.id === highlightId) - Number(a.id === highlightId)) : drafts;

  const endpoint = `${baseUrl}/api/v1/events/${event.publicId}/draft-result`;
  const token = TOKEN_BADGE[integrationTokenStatus()];

  return (
    <>
      <PageHeader
        eyebrow={event.name}
        title="Integrações"
        description="Resultado do Draft para o ProClubsFC e exports para o operador. Só drafts finalizados são expostos; contato, notas e avaliações nunca saem daqui."
      />

      <section className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="border border-line bg-bg-alt p-4">
          <div className="vl-eyebrow">Endpoint ProClubsFC · v{PROCLUBSFC_API_VERSION}</div>
          <dl className="mt-3 grid gap-2 text-sm">
            <div>
              <dt className="text-[10px] font-semibold tracking-[0.16em] text-text-dim uppercase">GET</dt>
              <dd>
                <code className="block overflow-x-auto border border-line bg-black/30 px-2 py-1.5 font-mono text-xs break-all whitespace-pre-wrap">
                  {endpoint}
                </code>
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold tracking-[0.16em] text-text-dim uppercase">Header</dt>
              <dd>
                <code className="block border border-line bg-black/30 px-2 py-1.5 font-mono text-xs">
                  Authorization: Bearer &lt;INTEGRATION_API_TOKEN&gt;
                </code>
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold tracking-[0.16em] text-text-dim uppercase">Exemplo</dt>
              <dd>
                <code className="block overflow-x-auto border border-line bg-black/30 px-2 py-1.5 font-mono text-xs whitespace-pre">
                  {`curl -H "Authorization: Bearer $INTEGRATION_API_TOKEN" \\\n  ${endpoint}`}
                </code>
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-text-dim">
            Devolve o draft finalizado mais recente deste evento (<span className="font-mono">eventId</span> ={" "}
            <span className="font-mono">{event.publicId}</span>). 404 enquanto não houver draft finalizado. Health check sem
            autenticação em <span className="font-mono">{baseUrl}/api/v1/health</span>.
          </p>
        </div>

        <div className="border border-line bg-bg-alt p-4">
          <div className="vl-eyebrow">Autenticação</div>
          <div className="mt-3">
            <ToneBadge tone={token.tone}>{token.label}</ToneBadge>
          </div>
          <p className="mt-2 text-xs text-text-dim">{token.hint}</p>
          <p className="mt-3 text-xs text-text-faint">
            O valor do token nunca é exibido aqui. Para trocar, edite o <span className="font-mono">.env</span> e reinicie a
            aplicação.
          </p>
        </div>
      </section>

      <section className="mt-8">
        <div className="mb-3 flex items-end justify-between gap-3">
          <h2 className="vl-title text-xl">Drafts finalizados</h2>
          <span className="text-xs text-text-dim">{drafts.length} draft(s)</span>
        </div>
        {drafts.length === 0 ? (
          <EmptyState
            title="Nenhum draft finalizado"
            description="Finalize um draft em Draft para liberar o export e a publicação no ProClubsFC."
          />
        ) : (
          <div className="border border-line">
            <Table>
              <TableHeader>
                <TableRow className="border-line">
                  <TableHead>Draft</TableHead>
                  <TableHead>Finalizado em</TableHead>
                  <TableHead className="text-right">Times</TableHead>
                  <TableHead className="text-right">Jogadores</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ordered.map((d) => {
                  const highlighted = d.id === highlightId;
                  return (
                    <TableRow key={d.id} className={cn("border-line", highlighted && "border-l-2 border-l-brand bg-surface-hover")}>
                      <TableCell>
                        <div className="font-semibold">{d.name}</div>
                        <div className="font-mono text-[11px] text-text-faint">{d.publicId}</div>
                      </TableCell>
                      <TableCell>{formatDateTime(d.finishedAt)}</TableCell>
                      <TableCell className="text-right tabular-nums">{d._count.teams}</TableCell>
                      <TableCell className="text-right tabular-nums">{d._count.picks}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <a
                            href={`/api/admin/drafts/${d.id}/export?format=csv`}
                            className={buttonVariants({ variant: "outline", size: "sm" })}
                          >
                            Exportar CSV
                          </a>
                          <a
                            href={`/api/admin/drafts/${d.id}/export?format=json`}
                            className={buttonVariants({ variant: "outline", size: "sm" })}
                          >
                            Exportar JSON
                          </a>
                          <PublishButton draftId={d.id} draftName={d.name} />
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </section>

      <section className="mt-8">
        <div className="mb-3 flex items-end justify-between gap-3">
          <h2 className="vl-title text-xl">Histórico de exports</h2>
          <span className="text-xs text-text-dim">últimos {exports.length}</span>
        </div>
        {exports.length === 0 ? (
          <EmptyState title="Nenhum export ainda" description="Cada download e cada publicação ficam registrados aqui." />
        ) : (
          <div className="border border-line">
            <Table>
              <TableHeader>
                <TableRow className="border-line">
                  <TableHead>Data</TableHead>
                  <TableHead>Formato</TableHead>
                  <TableHead>Destino</TableHead>
                  <TableHead>Draft</TableHead>
                  <TableHead>Operador</TableHead>
                  <TableHead>Payload</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {exports.map((x) => (
                  <TableRow key={x.id} className="border-line align-top">
                    <TableCell className="tabular-nums">{formatDateTime(x.createdAt)}</TableCell>
                    <TableCell className="font-mono text-xs uppercase">{x.format}</TableCell>
                    <TableCell>
                      <ToneBadge tone={x.target === PROCLUBSFC_TARGET ? "info" : "neutral"}>{x.target ?? "—"}</ToneBadge>
                    </TableCell>
                    <TableCell>{x.draft?.name ?? "—"}</TableCell>
                    <TableCell>{x.actor ?? "—"}</TableCell>
                    <TableCell className="whitespace-normal">
                      <details>
                        <summary className="cursor-pointer text-xs text-brand-soft select-none">ver payload</summary>
                        <pre className="mt-2 max-h-72 max-w-[60vw] overflow-auto border border-line bg-black/30 p-2 font-mono text-[11px] whitespace-pre">
                          {x.payload}
                        </pre>
                      </details>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </>
  );
}
