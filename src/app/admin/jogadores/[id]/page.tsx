import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { StatTile } from "@/components/admin/stat-tile";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PositionBadge, PositionStack } from "@/components/domain/position-badge";
import { AttendanceBadge, RegistrationStatusBadge, SessionStatusBadge, ToneBadge } from "@/components/domain/status-badge";
import { RegistrationActions } from "@/components/players/registration-actions";
import { PlayerNoteForm } from "@/components/players/player-notes";
import { formatDate, formatDateTime, formatScore } from "@/domain/format";
import { isPosition, POSITION_LABELS } from "@/domain/positions";
import {
  FOOT_LABELS,
  REGISTRATION_SOURCE_LABELS,
  REGISTRATION_STATUS_LABELS,
  registrationStatusSchema,
  type Attendance,
  type Foot,
  type RegistrationSource,
  type SessionStatus,
} from "@/domain/statuses";
import { getCurrentEvent } from "@/server/services/events";
import { getRegistrationProfile } from "@/server/services/players";
import { listOpenSessions } from "@/server/services/session-callups";

export default async function PlayerProfilePage(props: PageProps<"/admin/jogadores/[id]">) {
  const { id } = await props.params;
  const [reg, event] = await Promise.all([getRegistrationProfile(id), getCurrentEvent()]);
  if (!reg || !event || reg.eventId !== event.id) notFound();
  const sessions = await listOpenSessions(reg.eventId);
  const p = reg.player;

  return (
    <>
      <PageHeader
        eyebrow={reg.event.name}
        title={p.nickname}
        description={p.name ?? undefined}
        actions={
          <Link href={`/admin/jogadores/${reg.id}/editar`} className={buttonVariants({ variant: "outline" })}>
            <Pencil data-icon="inline-start" />
            Editar
          </Link>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3 border border-line bg-bg-alt px-4 py-3">
        <RegistrationStatusBadge status={reg.status} className="h-6 text-xs" />
        <PositionStack set={reg.positions} />
        {reg.finalPick ? (
          <ToneBadge tone="ok" className="h-6">
            Draft: {reg.finalPick.team.name}
          </ToneBadge>
        ) : null}
        <div className="ml-auto">
          <RegistrationActions registrationId={reg.id} status={reg.status} sessions={sessions} variant="buttons" />
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatTile value={reg.sessionPlayers.length} label="Sessões" />
        <StatTile value={reg.matchPlayers.length} label="Partidas" />
        <StatTile value={reg.evaluations.length} label="Avaliações" />
        <StatTile value={formatScore(reg.averageScore)} label="Média" accent />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Section title="Dados">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <Row k="Discord" v={p.discord} mono />
            <Row k="WhatsApp" v={p.whatsapp} mono />
            <Row k="EA ID" v={p.eaId} mono />
            <Row k="Plataforma" v={p.platform} />
            <Row k="Pé" v={reg.preferredFoot ? FOOT_LABELS[reg.preferredFoot as Foot] : null} />
            <Row k="Nascimento" v={p.birthDate ? formatDate(p.birthDate) : null} />
            <Row k="Cidade" v={[p.city, p.state].filter(Boolean).join(" / ") || null} />
            <Row
              k="Origem"
              v={reg.registrationSource ? REGISTRATION_SOURCE_LABELS[reg.registrationSource as RegistrationSource] : null}
            />
            <Row k="Inscrito em" v={formatDateTime(reg.registeredAt)} />
            <Row k="Obs. cadastro" v={p.notes} />
          </dl>
        </Section>

        <Section title="Experiência">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <Row k="Competitiva" v={reg.competitiveExperience} />
            <Row k="Times" v={reg.previousTeams} />
            <Row k="Ligas" v={reg.leaguesPlayed} />
            <Row k="Conquistas" v={reg.achievements} />
            <Row k="Disponib." v={reg.availability} />
          </dl>
        </Section>

        <Section title={`Sessões (${reg.sessionPlayers.length})`}>
          {reg.sessionPlayers.length === 0 ? (
            <Empty>Não convocado ainda.</Empty>
          ) : (
            <Table className="text-xs">
              <TableHeader>
                <TableRow className="border-line hover:bg-transparent">
                  <TableHead className="vl-eyebrow h-8">Sessão</TableHead>
                  <TableHead className="vl-eyebrow h-8">Data</TableHead>
                  <TableHead className="vl-eyebrow h-8">Status</TableHead>
                  <TableHead className="vl-eyebrow h-8">Presença</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {reg.sessionPlayers.map((sp) => (
                  <TableRow key={sp.id} className="border-line">
                    <TableCell className="py-1.5 font-semibold">{sp.session.name}</TableCell>
                    <TableCell className="py-1.5 text-text-dim">{formatDate(sp.session.date)}</TableCell>
                    <TableCell className="py-1.5">
                      <SessionStatusBadge status={sp.session.status as SessionStatus} />
                    </TableCell>
                    <TableCell className="py-1.5">
                      <AttendanceBadge attendance={sp.attendance as Attendance} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Section>

        <Section title={`Partidas (${reg.matchPlayers.length})`}>
          {reg.matchPlayers.length === 0 ? (
            <Empty>Nenhuma partida.</Empty>
          ) : (
            <Table className="text-xs">
              <TableHeader>
                <TableRow className="border-line hover:bg-transparent">
                  <TableHead className="vl-eyebrow h-8">Partida</TableHead>
                  <TableHead className="vl-eyebrow h-8">Sessão</TableHead>
                  <TableHead className="vl-eyebrow h-8">Time</TableHead>
                  <TableHead className="vl-eyebrow h-8">Posição</TableHead>
                  <TableHead className="vl-eyebrow h-8">Placar</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {reg.matchPlayers.map((mp) => (
                  <TableRow key={mp.id} className="border-line">
                    <TableCell className="py-1.5 font-semibold">{mp.match.name ?? "Partida"}</TableCell>
                    <TableCell className="py-1.5 text-text-dim">{mp.match.session.name}</TableCell>
                    <TableCell className="py-1.5">{mp.team === "A" ? mp.match.teamAName : mp.match.teamBName}</TableCell>
                    <TableCell className="py-1.5">
                      {isPosition(mp.position) ? <PositionBadge position={mp.position} /> : mp.position}
                    </TableCell>
                    <TableCell className="py-1.5 tabular-nums">
                      {mp.match.scoreA !== null && mp.match.scoreB !== null ? `${mp.match.scoreA} × ${mp.match.scoreB}` : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Section>

        <Section title={`Avaliações (${reg.evaluations.length}) · média ${formatScore(reg.averageScore)}`} className="lg:col-span-2">
          {reg.evaluations.length === 0 ? (
            <Empty>Sem avaliações.</Empty>
          ) : (
            <Table className="text-xs">
              <TableHeader>
                <TableRow className="border-line hover:bg-transparent">
                  <TableHead className="vl-eyebrow h-8">Data</TableHead>
                  <TableHead className="vl-eyebrow h-8">Sessão</TableHead>
                  <TableHead className="vl-eyebrow h-8">Posição</TableHead>
                  <TableHead className="vl-eyebrow h-8 text-right">Nota</TableHead>
                  <TableHead className="vl-eyebrow h-8">Comentário</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {reg.evaluations.map((e) => (
                  <TableRow key={e.id} className="border-line align-top">
                    <TableCell className="py-1.5 text-text-dim">
                      {formatDateTime(e.createdAt)}
                      {e.isSecond ? <ToneBadge tone="warn" className="ml-2">2ª</ToneBadge> : null}
                    </TableCell>
                    <TableCell className="py-1.5">{e.session?.name ?? "—"}</TableCell>
                    <TableCell className="py-1.5">
                      {e.positionPlayed && isPosition(e.positionPlayed) ? POSITION_LABELS[e.positionPlayed] : "—"}
                    </TableCell>
                    <TableCell className="py-1.5 text-right font-semibold tabular-nums">{formatScore(e.overall)}</TableCell>
                    <TableCell className="max-w-[40ch] py-1.5 whitespace-normal text-text-dim">
                      {e.comment ?? "—"}
                      {e.evaluator ? <span className="text-text-faint"> · {e.evaluator}</span> : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Section>

        <Section title={`Observações (${reg.notes.length})`}>
          <PlayerNoteForm registrationId={reg.id} />
          {reg.notes.length > 0 ? (
            <ul className="mt-3 flex flex-col divide-y divide-line text-sm">
              {reg.notes.map((n) => (
                <li key={n.id} className="py-2">
                  <p className="whitespace-pre-wrap">{n.text}</p>
                  <div className="mt-1 text-xs text-text-faint">
                    {formatDateTime(n.createdAt)}
                    {n.author ? ` · ${n.author}` : ""}
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </Section>

        <Section title="Histórico de status">
          {reg.statusHistory.length === 0 ? (
            <Empty>Sem histórico.</Empty>
          ) : (
            <ul className="flex flex-col divide-y divide-line text-sm">
              {reg.statusHistory.map((h) => {
                const to = registrationStatusSchema.safeParse(h.newStatus);
                const from = registrationStatusSchema.safeParse(h.previousStatus);
                return (
                  <li key={h.id} className="flex flex-wrap items-center gap-2 py-2">
                    <span className="text-xs text-text-faint tabular-nums">{formatDateTime(h.createdAt)}</span>
                    <span className="text-text-dim">
                      {from.success ? REGISTRATION_STATUS_LABELS[from.data] : "—"} →{" "}
                      <span className="font-semibold text-text">{to.success ? REGISTRATION_STATUS_LABELS[to.data] : h.newStatus}</span>
                    </span>
                    {h.reason ? <span className="text-xs text-text-dim">· {h.reason}</span> : null}
                    {h.actor ? <span className="text-xs text-text-faint">· {h.actor}</span> : null}
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        <Section title="Draft" className="lg:col-span-2">
          {reg.finalPick ? (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span className="font-display text-2xl font-extrabold uppercase">{reg.finalPick.team.name}</span>
              <span className="text-text-dim">
                {reg.finalPick.draft.name} · rodada {reg.finalPick.round} · pick {reg.finalPick.pickNumber}
              </span>
              <span className="text-xs text-text-faint">confirmado em {formatDateTime(reg.finalPick.confirmedAt)}</span>
            </div>
          ) : (
            <Empty>Ainda não sorteado.</Empty>
          )}
        </Section>
      </div>
    </>
  );
}

function Section({ title, className, children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <section className={`border border-line bg-bg-alt p-4 ${className ?? ""}`}>
      <h2 className="vl-title mb-3 text-lg">{title}</h2>
      {children}
    </section>
  );
}

function Row({ k, v, mono }: { k: string; v: string | null | undefined; mono?: boolean }) {
  return (
    <>
      <dt className="vl-eyebrow self-center">{k}</dt>
      <dd className={`min-w-0 break-words whitespace-pre-wrap ${mono ? "font-mono" : ""} ${v ? "" : "text-text-faint"}`}>
        {v || "—"}
      </dd>
    </>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-text-faint">{children}</p>;
}
