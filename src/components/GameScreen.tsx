"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PriceChart } from "./PriceChart";
import { RoundResult } from "./RoundResult";
import { StreakDots } from "./StreakDots";
import type {
  ActiveRoundState,
  Direction,
  FinishSummary,
  PriceTick,
  ResolvedRoundData,
} from "./types";

interface GameScreenProps {
  sessionId: string;
  nickname: string;
  initialTicks: PriceTick[];
  initialRemainingMs: number;
  onFinished: (summary: FinishSummary) => void;
}

export function GameScreen({
  sessionId,
  nickname,
  initialTicks,
  initialRemainingMs,
  onFinished,
}: GameScreenProps) {
  const [ticks, setTicks] = useState<PriceTick[]>(initialTicks);
  const [remainingMs, setRemainingMs] = useState<number>(initialRemainingMs);
  const [activeRound, setActiveRound] = useState<ActiveRoundState | null>(null);
  const [roundRemainingMs, setRoundRemainingMs] = useState<number>(0);
  const [canGuess, setCanGuess] = useState<boolean>(true);
  const [score, setScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [multiplier, setMultiplier] = useState<number>(1);
  const [nextRoundPoints, setNextRoundPoints] = useState<number>(10);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<ResolvedRoundData | null>(null);

  const lastTickRef = useRef<number>(
    initialTicks.length > 0 ? initialTicks[initialTicks.length - 1].tick : 0
  );
  const sessionDeadlineRef = useRef<number>(Date.now() + initialRemainingMs);
  const roundDeadlineRef = useRef<number>(0);
  const resolvingRef = useRef<string | null>(null);
  const finishingRef = useRef<boolean>(false);
  const activeRoundRef = useRef<ActiveRoundState | null>(null);

  useEffect(() => {
    activeRoundRef.current = activeRound;
  }, [activeRound]);

  const finishGame = useCallback(async () => {
    if (finishingRef.current) return;
    finishingRef.current = true;

    try {
      const res = await fetch(`/api/sessions/${sessionId}/finish`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        finishingRef.current = false;
        setErrorMsg(data?.error?.message ?? "خطا در پایان بازی.");
        return;
      }
      onFinished(data as FinishSummary);
    } catch {
      finishingRef.current = false;
      setErrorMsg("خطا در ارتباط با سرور برای ثبت نتیجه نهایی.");
    }
  }, [onFinished, sessionId]);

  const resolveRound = useCallback(
    async (roundId: string) => {
      if (resolvingRef.current === roundId || finishingRef.current) return;
      resolvingRef.current = roundId;

      try {
        const res = await fetch(
          `/api/sessions/${sessionId}/rounds/${roundId}`
        );
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data?.error?.message ?? "خطا در دریافت نتیجه راند.");
          resolvingRef.current = null;
          return;
        }

        if (data.status === "pending") {
          roundDeadlineRef.current = Date.now() + Math.max(250, data.remainingMs);
          resolvingRef.current = null;
          return;
        }

        const resolved = data as ResolvedRoundData;
        setScore(resolved.ui.totalScore);
        setStreak(resolved.ui.streak);
        setMultiplier(resolved.ui.nextMultiplier);
        setNextRoundPoints(resolved.ui.nextRoundPoints);
        setActiveRound(null);
        setRoundRemainingMs(0);
        setLastResult(resolved);
      } catch {
        setErrorMsg("خطا در دریافت نتیجه راند.");
      } finally {
        resolvingRef.current = null;
      }
    },
    [sessionId]
  );

  const pollPrices = useCallback(async () => {
    if (finishingRef.current) return;
    try {
      const res = await fetch(
        `/api/sessions/${sessionId}/prices?since=${lastTickRef.current}`
      );
      if (!res.ok) return;
      const data = await res.json();

      if (Array.isArray(data.ticks) && data.ticks.length > 0) {
        const incoming = data.ticks as PriceTick[];
        const maxIncoming = incoming[incoming.length - 1].tick;
        if (maxIncoming > lastTickRef.current) {
          lastTickRef.current = maxIncoming;
          setTicks((prev) => {
            const existingLast = prev.length > 0 ? prev[prev.length - 1].tick : -999;
            const fresh = incoming.filter((t) => t.tick > existingLast);
            return fresh.length > 0 ? [...prev, ...fresh] : prev;
          });
        }
      }

      sessionDeadlineRef.current = Date.now() + data.remainingMs;
      setRemainingMs(data.remainingMs);
      setCanGuess(Boolean(data.canGuess));

      if (data.activeRound?.readyToResolve) {
        void resolveRound(data.activeRound.id);
      }

      if (data.remainingMs <= 0) {
        void finishGame();
      }
    } catch {
      // Keep polling silently on transient blip
    }
  }, [finishGame, resolveRound, sessionId]);

  useEffect(() => {
    const pollId = setInterval(() => {
      void pollPrices();
    }, 850);

    const tickUiId = setInterval(() => {
      const rem = Math.max(0, sessionDeadlineRef.current - Date.now());
      setRemainingMs(rem);

      const currentRound = activeRoundRef.current;
      if (currentRound) {
        const roundRem = Math.max(0, roundDeadlineRef.current - Date.now());
        setRoundRemainingMs(roundRem);
        if (roundRem <= 0) {
          void resolveRound(currentRound.id);
        }
      }

      if (rem <= 0) {
        void finishGame();
      }
    }, 100);

    return () => {
      clearInterval(pollId);
      clearInterval(tickUiId);
    };
  }, [finishGame, pollPrices, resolveRound]);

  const handleGuess = async (direction: Direction) => {
    if (submitting || activeRound || !canGuess) return;
    setSubmitting(true);
    setErrorMsg(null);
    setLastResult(null);

    try {
      const res = await fetch(`/api/sessions/${sessionId}/guess`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ direction }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error?.message ?? "امکان ثبت پیش‌بینی وجود ندارد.");
        return;
      }

      roundDeadlineRef.current = Date.now() + 5050;
      setRoundRemainingMs(5000);
      setActiveRound({
        id: data.roundId,
        index: data.index,
        direction: data.direction,
        guessTick: data.guessTick,
        resolveTick: data.resolveTick,
        resolveAt: data.resolveAt,
        priceStart: data.priceStart,
      });
      setCanGuess(false);
      void pollPrices();
    } catch {
      setErrorMsg("خطا در ثبت پیش‌بینی.");
    } finally {
      setSubmitting(false);
    }
  };

  const remainingSeconds = Math.ceil(remainingMs / 1000);
  const progressPercent = Math.max(
    0,
    Math.min(100, (remainingMs / 60000) * 100)
  );
  const cutoffReached = remainingMs <= 5000;
  const streakDotsFilled = streak % 3;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-3 px-4 py-4 sm:py-6">
      {/* Top HUD */}
      <header className="ring-card rounded-3xl bg-white p-3.5 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[#454745]">بازیکن:</span>
            <span className="max-w-[120px] truncate text-sm font-extrabold text-[#0e0f0c]">
              {nickname}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-full bg-[#e2f6d5] px-3 py-1">
              <span className="font-display text-sm text-[#163300] tabular-nums">
                ×{multiplier}
              </span>
              <StreakDots filledCount={streakDotsFilled} />
            </div>

            <div className="font-display rounded-full bg-[#0e0f0c] px-4 py-1 text-base tabular-nums text-white">
              {score} امتیاز
            </div>
          </div>
        </div>

        {/* 60s countdown bar */}
        <div className="mt-3 flex items-center gap-2.5">
          <span
            className={`w-14 text-xs font-extrabold tabular-nums ${
              remainingSeconds <= 10 ? "text-[#d03238]" : "text-[#0e0f0c]"
            }`}
          >
            {remainingSeconds} ثانیه
          </span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#e8ebe6]">
            <div
              className={`h-full rounded-full transition-all duration-150 ${
                remainingSeconds <= 10 ? "bg-[#d03238]" : "bg-[#0e0f0c]"
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </header>

      {/* Live Canvas Chart */}
      <div className="relative flex-1 flex flex-col">
        <PriceChart ticks={ticks} activeRound={activeRound} />

        {/* Blurred chart overlay for round result */}
        {lastResult ? (
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setLastResult(null);
            }}
            className={`absolute inset-0 z-10 flex items-center justify-center rounded-3xl p-4 backdrop-blur-[6px] transition-colors duration-200 ${
              lastResult.correct ? "bg-[#0e0f0c]/20" : "bg-[#d03238]/12"
            }`}
          >
            <RoundResult
              result={lastResult}
              onDismiss={() => setLastResult(null)}
            />
          </div>
        ) : null}
      </div>

      {/* Error notice */}
      {errorMsg ? (
        <div className="rounded-2xl border border-[#d03238]/25 bg-[#fef2f2] px-3.5 py-2 text-xs font-semibold text-[#d03238]">
          {errorMsg}
        </div>
      ) : null}

      {/* Thumb-friendly Bottom Controls */}
      <footer className="pb-1">
        {activeRound ? (
          <div className="ring-card rounded-3xl bg-white p-4 text-center">
            <div className="flex items-center justify-center gap-2 text-sm font-extrabold text-[#0e0f0c]">
              <span
                className={`rounded-full px-3 py-0.5 text-xs font-bold ${
                  activeRound.direction === "UP"
                    ? "bg-[#e2f6d5] text-[#054d28]"
                    : "bg-[#fef2f2] text-[#d03238]"
                }`}
              >
                {activeRound.direction === "UP" ? "▲ بالا" : "▼ پایین"}
              </span>
              <span className="tabular-nums">
                از قیمت {activeRound.priceStart.toFixed(2)}
              </span>
            </div>
            <p className="mt-1.5 text-xs font-semibold text-[#454745] tabular-nums">
              {(roundRemainingMs / 1000).toFixed(1)} ثانیه تا اعلام نتیجه...
            </p>
          </div>
        ) : cutoffReached ? (
          <div className="ring-card rounded-3xl bg-white p-4 text-center text-sm font-semibold text-[#454745]">
            ۵ ثانیه پایانی — زمان ثبت پیش‌بینی تمام شد؛ تا پایان بازی صبر کنید.
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1 text-xs text-[#454745]">
              <span>پیش‌بینی ۵ ثانیه آینده</span>
              <span className="rounded-full bg-[#e2f6d5] px-2.5 py-0.5 font-bold text-[#054d28] tabular-nums">
                جایزه این راند: {nextRoundPoints} امتیاز
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={submitting || !canGuess}
                onClick={() => void handleGuess("UP")}
                className="btn-tactile font-display flex h-15 items-center justify-center gap-2 rounded-full bg-[#059669] text-2xl text-white hover:bg-[#047857] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e0f0c] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span aria-hidden="true" className="text-base">▲</span>
                <span>بالا</span>
              </button>

              <button
                type="button"
                disabled={submitting || !canGuess}
                onClick={() => void handleGuess("DOWN")}
                className="btn-tactile font-display flex h-15 items-center justify-center gap-2 rounded-full bg-[#d03238] text-2xl text-white hover:bg-[#b5262b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e0f0c] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span aria-hidden="true" className="text-base">▼</span>
                <span>پایین</span>
              </button>
            </div>
          </div>
        )}
      </footer>
    </div>
  );
}
