"use client";

import type { CSSProperties } from "react";
import { StreakDots } from "./StreakDots";
import type { FinishSummary, ResolvedRoundData } from "./types";

const SPARKS = [
  { sx: "-72px", sy: "-48px", sr: "-25deg", color: "#9fe870", pill: true },
  { sx: "76px", sy: "-44px", sr: "30deg", color: "#ffd11a", pill: false },
  { sx: "-94px", sy: "6px", sr: "-45deg", color: "#059669", pill: false },
  { sx: "92px", sy: "10px", sr: "40deg", color: "#9fe870", pill: true },
  { sx: "-48px", sy: "-74px", sr: "20deg", color: "#ffd11a", pill: true },
  { sx: "44px", sy: "-76px", sr: "-20deg", color: "#059669", pill: false },
  { sx: "-64px", sy: "52px", sr: "35deg", color: "#ffd11a", pill: false },
  { sx: "68px", sy: "48px", sr: "-35deg", color: "#9fe870", pill: true },
];

export function CelebrationSparks() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-visible"
    >
      <span className="animate-win-ring absolute inset-0 rounded-3xl ring-2 ring-[#9fe870]" />
      {SPARKS.map((s, idx) => (
        <span
          key={idx}
          style={
            {
              "--sx": s.sx,
              "--sy": s.sy,
              "--sr": s.sr,
              backgroundColor: s.color,
            } as CSSProperties
          }
          className={`spark-particle absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 ${
            s.pill ? "h-1.5 w-3 rounded-full" : "h-2 w-2 rounded-full"
          }`}
        />
      ))}
    </div>
  );
}

export function getRoundFeedbackCopy(result: ResolvedRoundData) {
  if (result.correct) {
    const nextBoost = result.ui.nextMultiplier + 1;
    const headline = `+${result.points} امتیاز`;
    const boostAlert = result.ui.multiplierJustIncreased
      ? `🔥 ضریب ×${result.ui.nextMultiplier} فعال شد`
      : null;

    const teaser = result.ui.multiplierJustIncreased
      ? `با ۳ پیش‌بینی درست دیگر ضریبت ×${nextBoost} می‌شود`
      : result.ui.correctUntilNextMultiplier === 1
        ? `یک پیش‌بینی درست دیگر و ضریبت می‌شود ×${nextBoost}`
        : `۲ پیش‌بینی درست دیگر تا ضریب ×${nextBoost}`;

    return {
      headline,
      boostAlert,
      teaser,
      nextRoundNote: `راند بعد: ${result.ui.nextRoundPoints} امتیاز`,
      dotsFilled: result.ui.multiplierJustIncreased ? 3 : result.ui.streakProgress,
    };
  }

  const isTie = result.priceEnd === result.priceStart;
  return {
    headline: isTie
      ? "قیمت برابر ماند — این‌بار نشد، ضریب به ×۱ برگشت"
      : "این‌بار نشد، ضریب به ×۱ برگشت",
    boostAlert: null,
    teaser: "با ۳ پیش‌بینی درست پشت‌سرهم دوباره ×۲ می‌شوی",
    nextRoundNote: `راند بعد: ${result.ui.nextRoundPoints} امتیاز`,
    dotsFilled: 0,
  };
}

export function getEndScreenMotivationalCopy(summary: FinishSummary): string {
  if (summary.isPersonalBest) {
    return "رکورد جدید خودت!";
  }
  if (summary.pointsToNextRank !== null && summary.nextRank !== null) {
    return `فقط ${summary.pointsToNextRank} امتیاز تا رتبه ${summary.nextRank}`;
  }
  if (summary.rank === 1 && summary.finalScore > 0) {
    return "در صدر جدول ایستادی!";
  }
  return "یه دست دیگه بزن و رکوردت رو بالا ببر!";
}

export function getReplayTargetMeta(summary: FinishSummary) {
  if (summary.pointsToNextRank !== null && summary.nextRank !== null) {
    const targetScore = summary.finalScore + summary.pointsToNextRank;
    const progressPercent =
      targetScore > 0
        ? Math.max(12, Math.min(92, Math.round((summary.finalScore / targetScore) * 100)))
        : 12;
    const estimatedWinsNeeded = Math.max(1, Math.ceil(summary.pointsToNextRank / 10));
    return {
      kind: "nextRank" as const,
      label: `فقط ${summary.pointsToNextRank} امتیاز تا رتبه ${summary.nextRank}`,
      sublabel: `حدود ${estimatedWinsNeeded} پیش‌بینی درست فاصله داری`,
      progressPercent,
    };
  }

  if (summary.isPersonalBest && summary.previousBestScore !== null) {
    const improvement = summary.finalScore - summary.previousBestScore;
    return {
      kind: "personalBest" as const,
      label: "رکورد جدید خودت!",
      sublabel: `+${improvement} امتیاز بهتر از رکورد قبلی (${summary.previousBestScore})`,
      progressPercent: 100,
    };
  }

  if (
    summary.previousBestScore !== null &&
    summary.finalScore <= summary.previousBestScore
  ) {
    const needed = summary.previousBestScore - summary.finalScore + 10;
    const progressPercent =
      summary.previousBestScore > 0
        ? Math.max(
            12,
            Math.min(
              95,
              Math.round((summary.finalScore / summary.previousBestScore) * 100)
            )
          )
        : 20;
    return {
      kind: "chaseSelf" as const,
      label: `بهترین رکورد خودت: ${summary.previousBestScore} امتیاز`,
      sublabel: `فقط ${needed} امتیاز تا شکستن رکورد شخصی`,
      progressPercent,
    };
  }

  return {
    kind: "top" as const,
    label: getEndScreenMotivationalCopy(summary),
    sublabel:
      summary.rank === 1 && summary.finalScore > 0
        ? "یک دست دیگر بزن و اختلاف امتیازت را بیشتر کن"
        : "دست بعدی با سرعت و تمرکز بیشتر امتیاز بالاتری بگیر",
    progressPercent: summary.rank === 1 && summary.finalScore > 0 ? 100 : 25,
  };
}

interface RoundResultProps {
  result: ResolvedRoundData;
  onDismiss: () => void;
}

export function RoundResult({ result, onDismiss }: RoundResultProps) {
  const copy = getRoundFeedbackCopy(result);
  const tone = result.correct ? "win" : "loss";

  return (
    <div
      role="status"
      className={`relative w-full max-w-sm rounded-3xl bg-white p-4 sm:p-5 text-[#0e0f0c] shadow-lg ${
        result.correct
          ? "animate-win-pop ring-2 ring-[#9fe870]"
          : "animate-loss-nudge ring-2 ring-[#d03238]/35"
      }`}
    >
      {result.correct ? <CelebrationSparks /> : null}

      <div className="relative flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`font-display inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-base tabular-nums ${
              result.correct
                ? "bg-[#e2f6d5] text-[#054d28]"
                : "bg-[#fef2f2] text-[#d03238]"
            }`}
          >
            {/* <span aria-hidden="true" className="font-sans text-xs font-black">
              {result.correct ? "✓" : "✕"}
            </span> */}
            <span>{copy.headline}</span>
          </span>
          {copy.boostAlert ? (
            <span className="font-display rounded-full bg-[#ffd11a] px-3 py-1 text-sm text-[#0e0f0c]">
              {copy.boostAlert}
            </span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="بستن نتیجه"
          className="btn-tactile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f4f5f1] text-lg leading-none text-[#454745] hover:bg-[#e8ebe6] hover:text-[#0e0f0c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e0f0c]"
        >
          ×
        </button>
      </div>

      <div
        className={`relative mt-3 flex items-center justify-between rounded-2xl px-3 py-2 text-xs ${
          result.correct
            ? "bg-[#f4f5f1] text-[#454745]"
            : "bg-[#fef2f2]/70 text-[#454745]"
        }`}
      >
        <span>
          انتخاب شما:{" "}
          <strong className="font-bold text-[#0e0f0c]">
            {result.direction === "UP" ? "▲ بالا" : "▼ پایین"}
          </strong>
        </span>
        <span className="font-mono font-bold text-[#0e0f0c] tabular-nums" dir="ltr">
          {result.priceStart.toFixed(2)} → {result.priceEnd.toFixed(2)}
        </span>
      </div>

      <div className="relative mt-3 flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
        <div className="flex items-center gap-2">
          <StreakDots filledCount={copy.dotsFilled} tone={tone} />
          <span className="font-medium text-[#454745]">{copy.teaser}</span>
        </div>
        <span className="rounded-full bg-[#0e0f0c] px-2.5 py-0.5 font-bold text-white tabular-nums">
          {copy.nextRoundNote}
        </span>
      </div>
    </div>
  );
}
