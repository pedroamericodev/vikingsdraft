"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { POSITION_LABELS, POSITION_SHORT, POSITIONS, type Position, type PositionSet } from "@/domain/positions";
import { DRAFT_STATUS_LABELS, type DraftMode, type DraftStatus } from "@/domain/statuses";

export type LivePick = {
  pickId: string;
  nickname: string;
  name: string | null;
  positions: PositionSet;
  assignedPosition: Position | null;
  teamName: string;
  pickNumber: number;
  round: number;
  status: "PENDING" | "CONFIRMED";
};

export type LiveState = {
  name: string;
  status: DraftStatus;
  mode: DraftMode;
  round: number;
  targetPerTeam: number | null;
  currentTeam: { id: string; name: string } | null;
  nextTeam: { id: string; name: string } | null;
  featured: LivePick | null;
  lastConfirmed: LivePick | null;
  pool: { total: number; byPosition: Record<Position, number> };
  teams: Array<{
    id: string;
    name: string;
    shortName: string | null;
    draftOrder: number | null;
    confirmedCount: number;
    players: Array<{ pickId: string; nickname: string; positions: PositionSet; assignedPosition: Position | null }>;
  }>;
};

const REVEAL = { duration: 0.6, ease: [0.16, 1, 0.3, 1] as const };
const POLL_MS = 3000;

function BigPosition({ position, level }: { position: Position; level: 1 | 2 | 3 }) {
  return (
    <span
      title={POSITION_LABELS[position]}
      className={cn(
        "inline-flex h-12 items-center border px-4 font-mono text-xl font-bold tracking-[0.16em] uppercase",
        level === 1 && "border-brand bg-brand/20 text-brand-bright",
        level === 2 && "border-white/30 bg-white/5 text-text-muted",
        level === 3 && "border-white/15 text-text-dim",
      )}
    >
      {POSITION_SHORT[position]}
    </span>
  );
}

function Eyebrow({ children, accent = false }: { children: React.ReactNode; accent?: boolean }) {
  return (
    <div className={cn("text-[11px] font-semibold tracking-[0.22em] uppercase", accent ? "text-brand-soft" : "text-text-dim")}>
      {children}
    </div>
  );
}

/**
 * Tela pública de transmissão. Só exibe o que o servidor já decidiu — a
 * animação é cosmética. Atualiza por router.refresh() a cada 3s.
 */
export function LiveBoard({ state }: { state: LiveState }) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const reveal = reduceMotion ? { duration: 0 } : REVEAL;

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const id = setInterval(tick, POLL_MS);
    return () => clearInterval(id);
  }, [router]);

  const featured = state.featured;
  const live = state.status === "LIVE";

  return (
    <main className="relative flex min-h-svh flex-col overflow-hidden bg-bg text-text vl-texture-wash">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-10 -right-10 font-display text-[40vh] leading-none font-extrabold select-none vl-outline-numeral"
      >
        {state.round}
      </div>

      <header className="relative z-10 flex items-center justify-between gap-6 border-b border-line px-[clamp(20px,3vw,56px)] py-5">
        <div className="flex items-center gap-3">
          <span className={cn("h-2 w-2", live ? "bg-brand vl-pulse" : "bg-marker-off")} aria-hidden />
          <Eyebrow>Vikings League · Draft</Eyebrow>
        </div>
        <div className="font-display text-[clamp(22px,2.2vw,34px)] leading-none font-extrabold uppercase">{state.name}</div>
        <Eyebrow accent={live}>{DRAFT_STATUS_LABELS[state.status]}</Eyebrow>
      </header>

      <section className="relative z-10 grid flex-1 grid-cols-1 gap-[clamp(20px,3vw,56px)] px-[clamp(20px,3vw,56px)] py-[clamp(20px,3vh,40px)] lg:grid-cols-[minmax(240px,1fr)_minmax(0,2.4fr)_minmax(240px,1fr)]">
        <div className="flex flex-col justify-between gap-8">
          <div>
            <Eyebrow>Rodada</Eyebrow>
            <div className="font-display text-[clamp(80px,12vh,150px)] leading-[0.82] font-extrabold">{state.round}</div>
          </div>
          <div>
            <Eyebrow accent>Time atual</Eyebrow>
            <div className="mt-2 font-display text-[clamp(36px,4.5vw,68px)] leading-[0.9] font-extrabold text-brand-soft uppercase text-balance">
              {state.currentTeam?.name ?? "—"}
            </div>
          </div>
          <div>
            <Eyebrow>Próximo</Eyebrow>
            <div className="mt-1 font-display text-[clamp(22px,2.4vw,34px)] leading-none font-bold uppercase text-text-muted">
              {state.nextTeam && state.nextTeam.id !== state.currentTeam?.id ? state.nextTeam.name : "—"}
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center border-x border-line px-[clamp(16px,2vw,40px)] text-center">
          <div aria-live="polite" aria-atomic="true">
          <AnimatePresence mode="wait">
            {featured ? (
              <motion.div
                key={featured.pickId + featured.status}
                initial={{ opacity: 0, y: 32, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reduceMotion ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -16, transition: { duration: 0.25 } }}
                transition={reveal}
                className="flex w-full flex-col items-center"
              >
                <Eyebrow accent={featured.status === "PENDING"}>
                  {featured.status === "PENDING" ? "Jogador sorteado" : "Último confirmado"} · pick #{featured.pickNumber}
                </Eyebrow>
                <div className="mt-4 max-w-[14ch] font-display text-[clamp(56px,9vw,150px)] leading-[0.85] font-extrabold uppercase text-balance">
                  {featured.nickname}
                </div>
                {featured.name && featured.name !== featured.nickname ? (
                  <div className="mt-3 text-[clamp(14px,1.3vw,20px)] text-text-dim">{featured.name}</div>
                ) : null}
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <BigPosition position={featured.positions.primaryPosition} level={1} />
                  {featured.positions.secondaryPosition ? (
                    <BigPosition position={featured.positions.secondaryPosition} level={2} />
                  ) : null}
                  {featured.positions.tertiaryPosition ? (
                    <BigPosition position={featured.positions.tertiaryPosition} level={3} />
                  ) : null}
                </div>
                <div className="mt-6 flex items-center gap-3 text-[clamp(14px,1.4vw,22px)] font-semibold tracking-[0.12em] uppercase">
                  <span className="text-text-dim">→</span>
                  <span className="text-brand-soft">{featured.teamName}</span>
                  {state.mode === "BALANCED" && featured.assignedPosition ? (
                    <span className="text-text-dim">· {POSITION_SHORT[featured.assignedPosition]}</span>
                  ) : null}
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="idle"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={reveal}
                className="font-display text-[clamp(28px,3vw,48px)] font-bold text-text-dim uppercase"
              >
                {state.status === "FINISHED" ? "Draft encerrado" : "Aguardando sorteio"}
              </motion.div>
            )}
          </AnimatePresence>
          </div>

          {state.lastConfirmed && featured && state.lastConfirmed.pickId !== featured.pickId ? (
            <div className="mt-10 border-t border-line pt-4">
              <Eyebrow>Último confirmado</Eyebrow>
              <div className="mt-1 font-display text-[clamp(18px,1.8vw,28px)] font-bold uppercase">
                {state.lastConfirmed.nickname}
                <span className="text-text-dim"> → {state.lastConfirmed.teamName}</span>
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex flex-col justify-between gap-8">
          <div>
            <Eyebrow>Restantes no pool</Eyebrow>
            <div className="font-display text-[clamp(80px,12vh,150px)] leading-[0.82] font-extrabold">{state.pool.total}</div>
          </div>
          <ul className="divide-y divide-line border-y border-line">
            {POSITIONS.map((p) => (
              <li key={p} className="flex items-baseline justify-between py-2">
                <span className="text-[11px] font-semibold tracking-[0.18em] text-text-dim uppercase">{POSITION_LABELS[p]}</span>
                <span className="font-display text-[clamp(24px,2.4vw,36px)] leading-none font-extrabold">
                  {state.pool.byPosition[p]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="relative z-10 border-t border-line-strong bg-black/25">
        <div className="grid grid-cols-2 divide-x divide-line md:grid-cols-3 xl:grid-cols-[repeat(auto-fit,minmax(220px,1fr))]">
          {state.teams.map((team) => {
            const current = team.id === state.currentTeam?.id;
            const remaining = state.targetPerTeam != null ? Math.max(0, state.targetPerTeam - team.confirmedCount) : 0;
            return (
              <div
                key={team.id}
                className={cn(
                  "min-h-[220px] px-[clamp(14px,1.6vw,24px)] py-4",
                  current && "bg-[linear-gradient(200deg,rgba(46,123,255,0.16),rgba(0,0,0,0)_72%)]",
                )}
              >
                <div className="flex items-baseline gap-2.5 border-b border-line pb-2">
                  <span className={cn("font-display text-3xl leading-none font-extrabold", current ? "text-brand-soft" : "text-text-dim")}>
                    {team.draftOrder ?? "—"}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-display text-xl leading-none font-bold uppercase">{team.name}</span>
                  <span className="font-mono text-xs text-text-dim">
                    {team.confirmedCount}
                    {state.targetPerTeam != null ? `/${state.targetPerTeam}` : ""}
                  </span>
                </div>
                <ol className="mt-2 space-y-1">
                  {team.players.map((p) => (
                    <motion.li
                      key={p.pickId}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={reveal}
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <span className="truncate font-semibold">{p.nickname}</span>
                      <span className="font-mono text-[10px] tracking-wider text-text-dim">
                        {state.mode === "BALANCED" && p.assignedPosition
                          ? POSITION_SHORT[p.assignedPosition]
                          : POSITION_SHORT[p.positions.primaryPosition]}
                      </span>
                    </motion.li>
                  ))}
                  {Array.from({ length: remaining }, (_, i) => (
                    <li key={`slot-${i}`} className="text-xs text-text-faint">
                      ·
                    </li>
                  ))}
                </ol>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
