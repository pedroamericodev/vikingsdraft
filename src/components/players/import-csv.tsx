"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatTile } from "@/components/admin/stat-tile";
import { ToneBadge } from "@/components/domain/status-badge";
import { PositionStack } from "@/components/domain/position-badge";
import { IMPORT_FIELD_LABELS } from "@/domain/csv";
import type { ImportPreview, ImportResult } from "@/server/services/import";
import { confirmImportAction, previewImportAction } from "@/server/actions/players";

export function ImportCsv() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [pending, startTransition] = useTransition();

  const readFile = (file: File) => {
    const reader = new FileReader();
    reader.onerror = () => toast.error("Não foi possível ler o arquivo.");
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      startTransition(async () => {
        const res = await previewImportAction(text);
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        setResult(null);
        setPreview(res.data);
      });
    };
    reader.readAsText(file, "utf-8");
  };

  const confirm = () => {
    if (!preview) return;
    const rows = preview.rows.filter((r) => r.values !== null).map((r) => ({ line: r.line, ...r.values! }));
    startTransition(async () => {
      const res = await confirmImportAction(rows);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setResult(res.data);
      setPreview(null);
      toast.success(`${res.data.created} jogador(es) importado(s).`);
      router.refresh();
    });
  };

  const reset = () => {
    setPreview(null);
    setResult(null);
    setFileName(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <a href="/admin/jogadores/importar/modelo" className={buttonVariants({ variant: "outline" })} download>
          <Download data-icon="inline-start" />
          Baixar modelo
        </a>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv,text/plain"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setFileName(f.name);
            readFile(f);
          }}
        />
        <Button onClick={() => inputRef.current?.click()} disabled={pending}>
          <Upload data-icon="inline-start" />
          Importar CSV
        </Button>
        {fileName ? <span className="text-sm text-text-dim">{fileName}</span> : null}
        {preview || result ? (
          <Button variant="ghost" onClick={reset} disabled={pending}>
            Limpar
          </Button>
        ) : null}
      </div>

      <p className="max-w-[70ch] text-sm text-text-dim">
        Colunas: nome, nickname*, discord, whatsapp, EA ID, plataforma, posição primária*, secundária, terciária.
        Aceita vírgula ou ponto-e-vírgula e cabeçalhos em português. Quem já tem inscrição no evento (mesmo Discord ou
        EA ID) é pulado.
      </p>

      {result ? <ImportSummary result={result} /> : null}
      {preview ? <PreviewTable preview={preview} onConfirm={confirm} pending={pending} /> : null}
    </div>
  );
}

function ImportSummary({ result }: { result: ImportResult }) {
  return (
    <div className="border border-line bg-bg-alt p-4">
      <div className="vl-eyebrow mb-3">Importação concluída</div>
      <div className="grid grid-cols-3 gap-2">
        <StatTile value={result.total} label="Enviadas" />
        <StatTile value={result.created} label="Criadas" accent />
        <StatTile value={result.skipped.length} label="Já existiam" />
      </div>
      {result.skipped.length > 0 ? (
        <ul className="mt-3 flex flex-col gap-0.5 text-xs text-text-dim">
          {result.skipped.map((s) => (
            <li key={s.line}>
              Linha {s.line} · <span className="font-semibold text-text">{s.nickname}</span> · {s.reason}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-4">
        <Link href="/admin/jogadores" className={buttonVariants({ variant: "outline" })}>
          Ver jogadores
        </Link>
      </div>
    </div>
  );
}

function PreviewTable({ preview, onConfirm, pending }: { preview: ImportPreview; onConfirm: () => void; pending: boolean }) {
  const importable = preview.valid - preview.existing;
  return (
    <div className="flex flex-col gap-3">
      {preview.headerErrors.length > 0 ? (
        <div className="border border-danger/50 bg-danger/10 p-3 text-sm">
          {preview.headerErrors.map((e) => (
            <div key={e}>{e}</div>
          ))}
        </div>
      ) : null}

      {preview.total > 0 ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 border border-line bg-bg-alt px-4 py-3">
            <div className="font-display text-xl font-extrabold uppercase">
              {preview.total} linhas · <span className="text-ok">{preview.valid} válidas</span> ·{" "}
              <span className={preview.invalid > 0 ? "text-danger" : "text-text-dim"}>{preview.invalid} inválidas</span>
              {preview.existing > 0 ? <span className="text-warn"> · {preview.existing} já existem</span> : null}
            </div>
            <Button onClick={onConfirm} disabled={pending || importable === 0}>
              Importar {importable} válida(s)
            </Button>
          </div>
          {preview.unknownColumns.length > 0 ? (
            <p className="text-xs text-text-faint">Colunas ignoradas: {preview.unknownColumns.join(", ")}</p>
          ) : null}

          <div className="border border-line bg-bg-alt">
            <Table className="text-xs">
              <TableHeader>
                <TableRow className="border-line hover:bg-transparent">
                  <TableHead className="vl-eyebrow h-9 w-14 pl-3">Linha</TableHead>
                  <TableHead className="vl-eyebrow h-9 w-20">Situação</TableHead>
                  <TableHead className="vl-eyebrow h-9">Nickname</TableHead>
                  <TableHead className="vl-eyebrow h-9">Discord</TableHead>
                  <TableHead className="vl-eyebrow h-9">Posições</TableHead>
                  <TableHead className="vl-eyebrow h-9">Erros / avisos</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {preview.rows.map((r) => (
                  <TableRow key={r.line} className="border-line align-top">
                    <TableCell className="py-1.5 pl-3 font-mono text-text-dim">{r.line}</TableCell>
                    <TableCell className="py-1.5">
                      {r.values === null ? (
                        <ToneBadge tone="danger">Erro</ToneBadge>
                      ) : r.willSkip ? (
                        <ToneBadge tone="warn">Já existe</ToneBadge>
                      ) : r.warnings.length > 0 ? (
                        <ToneBadge tone="warn">Aviso</ToneBadge>
                      ) : (
                        <ToneBadge tone="ok">OK</ToneBadge>
                      )}
                    </TableCell>
                    <TableCell className="py-1.5 font-semibold">{r.values?.nickname ?? r.raw.nickname ?? "—"}</TableCell>
                    <TableCell className="py-1.5 font-mono text-text-dim">{r.values?.discord ?? r.raw.discord ?? "—"}</TableCell>
                    <TableCell className="py-1.5">
                      {r.values ? (
                        <PositionStack set={r.values} />
                      ) : (
                        <span className="text-text-dim">
                          {[r.raw.primaryPosition, r.raw.secondaryPosition, r.raw.tertiaryPosition].filter(Boolean).join(" / ") || "—"}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="py-1.5 whitespace-normal">
                      {r.errors.map((e, i) => (
                        <div key={`e${i}`} className="text-danger">
                          {e.field !== "row" ? `${IMPORT_FIELD_LABELS[e.field]}: ` : ""}
                          {e.message}
                        </div>
                      ))}
                      {r.warnings.map((w, i) => (
                        <div key={`w${i}`} className="text-warn">
                          {w}
                        </div>
                      ))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      ) : null}
    </div>
  );
}
