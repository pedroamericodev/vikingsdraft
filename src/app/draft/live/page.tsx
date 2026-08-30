import { redirect } from "next/navigation";
import { findLiveDraftPublicId } from "@/server/services/draft";

export const dynamic = "force-dynamic";
export const metadata = { title: "Draft Live" };

/** Sem id: vai para o draft em andamento (ou o último finalizado). */
export default async function DraftLiveIndex() {
  const publicId = await findLiveDraftPublicId();
  if (publicId) redirect(`/draft/live/${publicId}`);
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 bg-bg text-center text-text vl-texture-wash">
      <div className="text-[11px] font-semibold tracking-[0.22em] text-text-dim uppercase">Vikings League · Draft</div>
      <h1 className="font-display text-[clamp(40px,7vw,96px)] leading-[0.88] font-extrabold uppercase">
        Nenhum draft <span className="text-brand">em andamento</span>
      </h1>
    </main>
  );
}
