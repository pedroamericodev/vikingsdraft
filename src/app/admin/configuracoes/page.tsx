import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/admin/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToneBadge } from "@/components/domain/status-badge";
import { EVENT_STATUS_LABELS } from "@/domain/statuses";
import { formatDate, formatDateTime } from "@/domain/format";
import { getCurrentEvent, listEvents } from "@/server/services/events";
import { listAuditActions, listAuditLog } from "@/server/services/audit-log";
import { EventForm } from "./event-form";
import { EventSelectButton, EventStatusSelect } from "./event-row-actions";
import { CopyUrl } from "./copy-url";
import { AuditFilter } from "./audit-filter";

export const metadata = { title: "Configurações" };

function prettyPayload(raw: string | null): string | null {
  if (!raw) return null;
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export default async function ConfiguracoesPage(props: PageProps<"/admin/configuracoes">) {
  const { action } = await props.searchParams;
  const actionFilter = typeof action === "string" && action ? action : null;

  const [events, current, counts, audit, actions] = await Promise.all([
    listEvents(),
    getCurrentEvent(),
    prisma.tryoutRegistration.groupBy({ by: ["eventId"], _count: { _all: true } }),
    listAuditLog({ action: actionFilter, limit: 100 }),
    listAuditActions(),
  ]);
  const countByEvent = new Map(counts.map((c) => [c.eventId, c._count._all]));

  return (
    <div className="space-y-10">
      <PageHeader eyebrow="Administração" title="Configurações" description="Eventos, inscrição pública e trilha de auditoria." />

      <section>
        <h2 className="vl-eyebrow mb-3">Eventos</h2>
        {events.length === 0 ? (
          <p className="border border-dashed border-line px-4 py-4 text-sm text-text-faint">Nenhum evento cadastrado.</p>
        ) : (
          <div className="border border-line">
            <Table>
              <TableHeader>
                <TableRow className="border-line">
                  <TableHead className="vl-eyebrow h-8">Evento</TableHead>
                  <TableHead className="vl-eyebrow h-8">Status</TableHead>
                  <TableHead className="vl-eyebrow h-8">Datas</TableHead>
                  <TableHead className="vl-eyebrow h-8 text-right">Inscrições</TableHead>
                  <TableHead className="vl-eyebrow h-8 text-right">Corrente</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {events.map((e) => (
                  <TableRow key={e.id} className="border-line">
                    <TableCell>
                      <div className="font-semibold">{e.name}</div>
                      <div className="font-mono text-[11px] text-text-faint">{e.slug}</div>
                    </TableCell>
                    <TableCell>
                      <EventStatusSelect eventId={e.id} status={e.status} />
                    </TableCell>
                    <TableCell className="text-xs text-text-dim">
                      {formatDate(e.startDate)} → {formatDate(e.endDate)}
                    </TableCell>
                    <TableCell className="text-right font-mono">{countByEvent.get(e.id) ?? 0}</TableCell>
                    <TableCell className="text-right">
                      {current?.id === e.id ? (
                        <ToneBadge tone="info">Corrente</ToneBadge>
                      ) : (
                        <EventSelectButton eventId={e.id} />
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>

      <section className="grid gap-8 lg:grid-cols-2">
        <div>
          <h2 className="vl-eyebrow mb-3">Novo evento</h2>
          <EventForm />
        </div>

        <div>
          <h2 className="vl-eyebrow mb-3">Inscrição pública</h2>
          {current ? (
            <div className="border border-line bg-bg-alt p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{current.name}</span>
                <ToneBadge tone={current.status === "REGISTRATION_OPEN" ? "ok" : "danger"}>
                  {EVENT_STATUS_LABELS[current.status]}
                </ToneBadge>
              </div>
              <p className="mt-2 text-xs text-text-dim">
                O formulário só aceita inscrição enquanto o evento estiver em &quot;Inscrições abertas&quot;. Fora disso, a
                página mostra &quot;Inscrições encerradas&quot;.
              </p>
              <CopyUrl path={`/inscricao?evento=${encodeURIComponent(current.slug)}`} />
            </div>
          ) : (
            <p className="border border-dashed border-line px-4 py-4 text-sm text-text-faint">
              Crie um evento para gerar o link de inscrição.
            </p>
          )}
        </div>
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="vl-eyebrow">Auditoria · últimos {audit.length}</h2>
          <AuditFilter actions={actions} current={actionFilter} />
        </div>
        {audit.length === 0 ? (
          <p className="border border-dashed border-line px-4 py-4 text-sm text-text-faint">Nenhum registro.</p>
        ) : (
          <div className="border border-line">
            <Table>
              <TableHeader>
                <TableRow className="border-line">
                  <TableHead className="vl-eyebrow h-8">Data</TableHead>
                  <TableHead className="vl-eyebrow h-8">Ação</TableHead>
                  <TableHead className="vl-eyebrow h-8">Entidade</TableHead>
                  <TableHead className="vl-eyebrow h-8">Actor</TableHead>
                  <TableHead className="vl-eyebrow h-8">Payload</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {audit.map((a) => {
                  const payload = prettyPayload(a.payload);
                  return (
                    <TableRow key={a.id} className="border-line align-top">
                      <TableCell className="font-mono text-xs text-text-dim">{formatDateTime(a.createdAt)}</TableCell>
                      <TableCell className="font-mono text-xs font-semibold">{a.action}</TableCell>
                      <TableCell className="text-xs">
                        {a.entity}
                        {a.entityId ? <span className="ml-1 font-mono text-text-faint">{a.entityId}</span> : null}
                      </TableCell>
                      <TableCell className="text-xs text-text-dim">{a.actor ?? "—"}</TableCell>
                      <TableCell className="whitespace-normal">
                        {payload ? (
                          <details>
                            <summary className="cursor-pointer text-xs text-brand-soft">ver</summary>
                            <pre className="mt-1 max-w-[60ch] overflow-x-auto bg-black/30 p-2 font-mono text-[11px] whitespace-pre-wrap text-text-muted">
                              {payload}
                            </pre>
                          </details>
                        ) : (
                          <span className="text-xs text-text-faint">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </div>
  );
}
