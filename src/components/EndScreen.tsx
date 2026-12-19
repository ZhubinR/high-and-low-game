"use client";

import { Leaderboard } from "./Leaderboard";
import { CelebrationSparks, getReplayTargetMeta } from "./RoundResult";
import type { FinishSummary } from "./types";

interface EndScreenProps {
  summary: FinishSummary;
  starting: boolean;
  errorMsg?: string | null;
  onPlayAgain: () => void;
  onChangeNickname: () => void;
}

export function EndScreen({
  summary,
  starting,
  errorMsg,
  onPlayAgain,
  onChangeNickname,
}: EndScreenProps) {
  const target = getReplayTargetMeta(summary);
  const shouldCelebrate =
    summary.isPersonalBest || (summary.rank === 1 && summary.finalScore > 0);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-4 px-4 py-6">
      <section className="animate-enter rounded-3xl bg-[#0e0f0c] p-5 text-center text-white sm:p-6">
        <div className="flex items-center justify-between gap-2 text-xs text-white/70">
          <span>پایان دست • {summary.nickname}</span>
          <span className="rounded-full bg-white/10 px-3 py-1 font-bold text-white tabular-nums">
            رتبه {summary.rank} از {summary.totalFinished}
          </span>
        </div>

        <div className="relative mt-4 inline-block px-6 py-2">
          {shouldCelebrate ? <CelebrationSparks /> : null}
          <p className="relative font-display text-6xl tracking-tight tabular-nums text-white">
            {summary.finalScore}
            <span className="mr-2 font-sans text-base font-bold text-white/65">
              امتیاز
            </span>
          </p>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs">
          <span className="rounded-full bg-white/10 px-3 py-1 font-medium text-white/90 tabular-nums">
            {summary.summary.correctCount} پیش‌بینی درست از{" "}
            {summary.summary.resolvedCount} راند
          </span>
          {summary.isPersonalBest ? (
            <span className="rounded-full bg-[#9fe870] px-3 py-1 font-extrabold text-[#163300]">
              رکورد شخصی جدید
            </span>
          ) : null}
        </div>

        {/* Visual replay target progress */}
        <div className="mt-5 rounded-2xl bg-white/8 p-4 text-right">
          <div className="flex items-center justify-between gap-2">
            <p className="font-display text-base text-[#9fe870]">
              {target.label}
            </p>
            <span className="text-xs font-bold tabular-nums text-white/75">
              {target.progressPercent}%
            </span>
          </div>
          <p className="mt-1 text-xs text-white/75">{target.sublabel}</p>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-[#9fe870] transition-all duration-500"
              style={{ width: `${target.progressPercent}%` }}
            />
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          {errorMsg ? (
            <p className="rounded-xl bg-[#d03238]/20 px-3 py-2 text-xs font-semibold text-[#ffc091]">
              {errorMsg}
            </p>
          ) : null}

          <button
            type="button"
            disabled={starting}
            onClick={onPlayAgain}
            className="btn-tactile font-display flex h-13 w-full items-center justify-center rounded-full bg-[#9fe870] text-xl text-[#163300] hover:bg-[#b6f08e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9fe870] disabled:opacity-50"
          >
            {starting ? "در حال شروع دست جدید..." : "دوباره بازی کن"}
          </button>

          <button
            type="button"
            disabled={starting}
            onClick={onChangeNickname}
            className="btn-tactile h-11 w-full rounded-full bg-white/8 text-xs font-semibold text-white/80 hover:bg-white/14 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            تغییر نام مستعار
          </button>
        </div>
      </section>

      <Leaderboard
        entries={summary.leaderboard}
        highlightSessionId={summary.sessionId}
      />
    </main>
  );
}
