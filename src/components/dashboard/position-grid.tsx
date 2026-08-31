import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { POSITION_LABELS, POSITION_SHORT } from "@/domain/positions";
import type { PositionStats } from "@/server/services/dashboard";

/** Leitura operacional por posição, sem transformar cada posição em um card. */
export function PositionGrid({ stats }: { stats: PositionStats[] }) {
  return (
    <div className="border-y border-line">
      <Table className="text-sm">
        <TableHeader>
          <TableRow className="border-line hover:bg-transparent">
            <TableHead className="vl-eyebrow h-8 pl-0">Posição</TableHead>
            <TableHead className="vl-eyebrow h-8 text-right">Inscritos</TableHead>
            <TableHead className="vl-eyebrow h-8 text-right">Avaliados</TableHead>
            <TableHead className="vl-eyebrow h-8 text-right">Pendentes</TableHead>
            <TableHead className="vl-eyebrow h-8 pr-0 text-right">Ativos</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {stats.map((s) => (
            <TableRow key={s.position} className="border-line last:border-0">
              <TableCell className="py-2 pl-0">
                <Link
                  href={`/admin/jogadores?pos=${s.position}&posLevel=primary`}
                  className="group flex items-baseline gap-2"
                  title={`${POSITION_LABELS[s.position]} — ver jogadores`}
                >
                  <span className="font-display text-2xl leading-none font-extrabold group-hover:text-brand-soft">{POSITION_SHORT[s.position]}</span>
                  <span className="hidden text-xs text-text-faint sm:inline">{POSITION_LABELS[s.position]}</span>
                </Link>
              </TableCell>
              <TableCell className="py-2 text-right font-mono tabular-nums">{s.registered}</TableCell>
              <TableCell className="py-2 text-right font-mono tabular-nums">{s.evaluated}</TableCell>
              <TableCell className="py-2 text-right font-mono tabular-nums text-warn">{s.pending}</TableCell>
              <TableCell className="py-2 pr-0 text-right font-mono font-semibold tabular-nums text-brand-soft">{s.active}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
