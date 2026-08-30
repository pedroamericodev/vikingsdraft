"use client";

import { useSyncExternalStore } from "react";
import { Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

const noop = () => () => {};

export function CopyUrl({ path }: { path: string }) {
  // Origin só existe no cliente; no SSR mostra o path relativo.
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => "");
  const url = origin + path;

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <code className="min-w-0 flex-1 truncate border border-line-strong bg-black/30 px-2 py-1.5 font-mono text-xs">
        {url}
      </code>
      <Button
        variant="outline"
        size="sm"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            toast.success("Link copiado.");
          } catch {
            toast.error("Não foi possível copiar. Selecione o texto manualmente.");
          }
        }}
      >
        <Copy data-icon="inline-start" />
        Copiar
      </Button>
      <a
        href={path}
        target="_blank"
        rel="noreferrer"
        className="inline-flex h-7 items-center gap-1 px-2 text-xs text-text-dim hover:text-text"
      >
        <ExternalLink width={14} height={14} aria-hidden />
        Abrir
      </a>
    </div>
  );
}
