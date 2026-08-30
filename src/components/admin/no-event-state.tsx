import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export function NoEventState() {
  return (
    <div className="mx-auto mt-16 max-w-md border border-line-strong bg-bg-alt p-8 text-center">
      <div className="vl-eyebrow">Nenhum evento</div>
      <h1 className="vl-title mt-2 text-3xl">Crie a primeira peneira</h1>
      <p className="mt-3 text-sm text-text-dim">
        Todo o painel opera sobre um evento (edição da peneira). Cadastre um em Configurações.
      </p>
      <Link href="/admin/configuracoes" className={buttonVariants({ className: "mt-6" })}>
        Ir para Configurações
      </Link>
    </div>
  );
}
