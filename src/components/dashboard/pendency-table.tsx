import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PositionStack } from "@/components/domain/position-badge";
import { RegistrationStatusBadge } from "@/components/domain/status-badge";
import { PENDENCY_KEYS, PENDENCY_LABELS, type Pendencies, type PendencyItem, type PendencyKey } from "@/server/services/dashboard";

export function PendencyTable({ items }: { items: PendencyItem[] }) {
  if (items.length === 0) {
    return <p className="border border-dashed border-line px-4 py-4 text-sm text-text-faint">Nenhuma pendência.</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow className="border-line">
          <TableHead className="vl-eyebrow h-8">Jogador</TableHead>
          <TableHead className="vl-eyebrow h-8">Posições</TableHead>
          <TableHead className="vl-eyebrow h-8">Status</TableHead>
          <TableHead className="vl-eyebrow h-8">Detalhe</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((i) => (
          <TableRow key={i.registrationId} className="border-line">
            <TableCell>
              <Link href={`/admin/jogadores/${i.registrationId}`} className="font-semibold hover:text-brand-soft">
                {i.nickname}
              </Link>
              {i.name && i.name !== i.nickname ? <span className="ml-2 text-xs text-text-faint">{i.name}</span> : null}
            </TableCell>
            <TableCell>
              <PositionStack set={i.positions} />
            </TableCell>
            <TableCell>
              <RegistrationStatusBadge status={i.status} />
            </TableCell>
            <TableCell className="text-xs text-text-dim">{i.detail ?? "—"}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** Bloco compacto do dashboard: contagem por pendência com link para a seção. */
export function PendencySummary({ counts }: { counts: Record<PendencyKey, number> }) {
  const total = PENDENCY_KEYS.reduce((acc, k) => acc + counts[k], 0);
  return (
    <div className="border border-line bg-bg-alt">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div>
          <div className="vl-eyebrow">Pendências</div>
          <div className="font-display text-2xl leading-none font-extrabold uppercase">
            {total} <span className="text-base text-text-dim">itens</span>
          </div>
        </div>
        <Link href="/admin/pendencias" className="vl-eyebrow text-brand-soft hover:text-brand-bright">
          Ver todas →
        </Link>
      </div>
      <ul className="divide-y divide-line">
        {PENDENCY_KEYS.map((k) => (
          <li key={k}>
            <Link
              href={`/admin/pendencias#${k}`}
              className="flex items-center justify-between px-4 py-2 text-sm transition-colors hover:bg-surface-hover"
            >
              <span className={counts[k] > 0 ? "text-text" : "text-text-faint"}>{PENDENCY_LABELS[k].title}</span>
              <span
                className={`font-mono text-sm font-semibold ${counts[k] > 0 ? "text-warn" : "text-text-faint"}`}
              >
                {counts[k]}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PendencySections({ pendencies }: { pendencies: Pendencies }) {
  return (
    <div className="space-y-10">
      {PENDENCY_KEYS.map((k) => (
        <section key={k} id={k} className="scroll-mt-20">
          <div className="mb-3 flex items-baseline gap-3 border-b border-line-strong pb-2">
            <h2 className="vl-title text-2xl">{PENDENCY_LABELS[k].title}</h2>
            <span className="font-display text-2xl font-extrabold text-brand-soft">{pendencies[k].length}</span>
            <span className="text-xs text-text-dim">{PENDENCY_LABELS[k].description}</span>
          </div>
          <PendencyTable items={pendencies[k]} />
        </section>
      ))}
    </div>
  );
}
