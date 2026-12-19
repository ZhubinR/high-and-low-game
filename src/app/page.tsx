"use client";

import { useEffect, useState } from "react";
import { EndScreen } from "@/components/EndScreen";
import { GameScreen } from "@/components/GameScreen";
import { Leaderboard } from "@/components/Leaderboard";
import type {
  FinishSummary,
  LeaderboardEntry,
  PriceTick,
} from "@/components/types";

type ScreenState =
  | { phase: "nickname" }
  | {
      phase: "playing";
      sessionId: string;
      nickname: string;
      initialTicks: PriceTick[];
      initialRemainingMs: number;
    }
  | {
      phase: "finished";
      summary: FinishSummary;
    };

export default function HomePage() {
  const [screen, setScreen] = useState<ScreenState>({ phase: "nickname" });
  const [nicknameInput, setNicknameInput] = useState("");
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);

  useEffect(() => {
    if (screen.phase !== "nickname") return;
    fetch("/api/leaderboard")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.leaderboard) setLeaderboard(data.leaderboard);
      })
      .catch(() => {});
  }, [screen.phase]);

  const startSession = async (rawNickname: string) => {
    const trimmed = rawNickname.trim();
    if (!trimmed) {
      setStartError("لطفاً نام مستعار خود را وارد کنید.");
      return;
    }

    setStarting(true);
    setStartError(null);
    try {
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStartError(data?.error?.message ?? "شروع بازی با خطا مواجه شد.");
        return;
      }

      setNicknameInput(data.nickname);
      setScreen({
        phase: "playing",
        sessionId: data.sessionId,
        nickname: data.nickname,
        initialTicks: data.ticks,
        initialRemainingMs: data.remainingMs,
      });
    } catch {
      setStartError("خطا در برقراری ارتباط با سرور.");
    } finally {
      setStarting(false);
    }
  };

  if (screen.phase === "playing") {
    return (
      <GameScreen
        key={screen.sessionId}
        sessionId={screen.sessionId}
        nickname={screen.nickname}
        initialTicks={screen.initialTicks}
        initialRemainingMs={screen.initialRemainingMs}
        onFinished={(summary) => setScreen({ phase: "finished", summary })}
      />
    );
  }

  if (screen.phase === "finished") {
    return (
      <EndScreen
        summary={screen.summary}
        starting={starting}
        errorMsg={startError}
        onPlayAgain={() => void startSession(screen.summary.nickname)}
        onChangeNickname={() => {
          setStartError(null);
          setScreen({ phase: "nickname" });
        }}
      />
    );
  }

  const topPlayer = leaderboard[0] ?? null;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-4 px-4 py-6">
      <section className="animate-enter ring-card rounded-3xl bg-white p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-4xl tracking-tight text-[#0e0f0c]">
              بالا یا پایین؟
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[#454745]">
              در ۶۰ ثانیه مسیر بعدی نمودار زنده را حدس بزن و با راندهای پیاپی
              ضریب امتیازت را چندبرابر کن.
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-[#e2f6d5] px-3 py-1 text-xs font-extrabold text-[#054d28]">
            ۶۰ ثانیه
          </span>
        </div>

        {/* Challenge target banner when a leaderboard leader exists */}
        {topPlayer ? (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-[#0e0f0c] px-4 py-3 text-white">
            <div>
              <p className="text-xs text-white/70">رکورد فعلی صدر جدول</p>
              <p className="mt-0.5 text-sm font-bold">
                {topPlayer.nickname} — می‌تونی رکوردش رو بزنی؟
              </p>
            </div>
            <span className="font-display rounded-full bg-[#ffd11a] px-3.5 py-1 text-base text-[#0e0f0c] tabular-nums">
              {topPlayer.finalScore} امتیاز
            </span>
          </div>
        ) : null}

        {/* Quick rule summary chips */}
        <div className="mt-4 grid grid-cols-2 gap-2 text-center">
          <div className="rounded-2xl bg-[#f4f5f1] px-2 py-2.5">
            <p className="text-xs text-[#454745]">هر راند</p>
            <p className="mt-0.5 text-sm font-extrabold text-[#0e0f0c]">
              ۵ ثانیه
            </p>
          </div>
          <div className="rounded-2xl bg-[#f4f5f1] px-2 py-2.5">
            <p className="text-xs text-[#454745]">۳ درست پیاپی</p>
            <p className="mt-0.5 text-sm font-extrabold text-[#054d28]">
              ضریب ×۲
            </p>
          </div>
        </div>

        <form
          className="mt-5 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void startSession(nicknameInput);
          }}
        >
          <div>
            <label
              htmlFor="nickname"
              className="mb-1.5 block text-xs font-bold text-[#0e0f0c]"
            >
              نام مستعار
            </label>
            <input
              id="nickname"
              type="text"
              maxLength={30}
              value={nicknameInput}
              onChange={(e) => setNicknameInput(e.target.value)}
              placeholder="مثلاً سارا"
              className="h-12 w-full rounded-2xl border border-[#0e0f0c]/15 bg-[#f4f5f1]/60 px-4 text-sm font-medium text-[#0e0f0c] outline-none transition focus:border-[#0e0f0c] focus:bg-white focus:ring-2 focus:ring-[#0e0f0c]/10"
            />
          </div>

          {startError ? (
            <p className="text-xs font-semibold text-[#d03238]">{startError}</p>
          ) : null}

          <button
            type="submit"
            disabled={starting}
            className="btn-tactile font-display flex h-13 w-full items-center justify-center rounded-full bg-[#9fe870] text-xl text-[#163300] hover:bg-[#b6f08e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e0f0c] disabled:opacity-50"
          >
            {starting ? "در حال شروع..." : "شروع بازی"}
          </button>
        </form>
      </section>

      <Leaderboard entries={leaderboard} compact />
    </main>
  );
}
