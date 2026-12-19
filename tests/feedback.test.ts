import { describe, expect, it } from "vitest";
import {
  getEndScreenMotivationalCopy,
  getReplayTargetMeta,
  getRoundFeedbackCopy,
} from "@/components/RoundResult";
import type { FinishSummary, ResolvedRoundData } from "@/components/types";

function makeRound(
  overrides: Omit<Partial<ResolvedRoundData>, "ui"> & {
    ui?: Partial<ResolvedRoundData["ui"]>;
  }
): ResolvedRoundData {
  return {
    status: "resolved",
    roundId: "r1",
    index: 1,
    direction: "UP",
    guessTick: 0,
    resolveTick: 20,
    priceStart: 100,
    priceEnd: 102,
    correct: true,
    multiplier: 1,
    points: 10,
    ...overrides,
    ui: {
      totalScore: 10,
      streak: 1,
      nextMultiplier: 1,
      nextRoundPoints: 10,
      streakProgress: 1,
      correctUntilNextMultiplier: 2,
      multiplierJustIncreased: false,
      ...overrides.ui,
    },
  };
}

describe("RoundResult and EndScreen motivational loop", () => {
  it("shows progress teaser for 1st and 2nd wins, then celebrates x2 boost on 3rd win", () => {
    const win1 = getRoundFeedbackCopy(
      makeRound({
        points: 10,
        ui: {
          streak: 1,
          streakProgress: 1,
          correctUntilNextMultiplier: 2,
          nextMultiplier: 1,
          nextRoundPoints: 10,
          multiplierJustIncreased: false,
        },
      })
    );
    expect(win1.headline).toBe("+10 امتیاز");
    expect(win1.dotsFilled).toBe(1);
    expect(win1.teaser).toContain("۲ پیش‌بینی درست دیگر");
    expect(win1.boostAlert).toBeNull();

    const win2 = getRoundFeedbackCopy(
      makeRound({
        points: 10,
        ui: {
          streak: 2,
          streakProgress: 2,
          correctUntilNextMultiplier: 1,
          nextMultiplier: 1,
          nextRoundPoints: 10,
          multiplierJustIncreased: false,
        },
      })
    );
    expect(win2.dotsFilled).toBe(2);
    expect(win2.teaser).toContain("یک پیش‌بینی درست دیگر");

    const win3 = getRoundFeedbackCopy(
      makeRound({
        points: 10,
        ui: {
          streak: 3,
          streakProgress: 0,
          correctUntilNextMultiplier: 3,
          nextMultiplier: 2,
          nextRoundPoints: 20,
          multiplierJustIncreased: true,
        },
      })
    );
    expect(win3.dotsFilled).toBe(3);
    expect(win3.boostAlert).toContain("🔥 ضریب ×2 فعال شد");
    expect(win3.nextRoundNote).toContain("20 امتیاز");
  });

  it("shows non-scolding reset and tie feedback on wrong rounds", () => {
    const loss = getRoundFeedbackCopy(
      makeRound({
        priceStart: 100,
        priceEnd: 98,
        correct: false,
        points: 0,
        ui: {
          streak: 0,
          streakProgress: 0,
          correctUntilNextMultiplier: 3,
          nextMultiplier: 1,
          nextRoundPoints: 10,
          multiplierJustIncreased: false,
        },
      })
    );
    expect(loss.headline).toBe("این‌بار نشد، ضریب به ×۱ برگشت");
    expect(loss.teaser).toContain("۳ پیش‌بینی درست پشت‌سرهم");
    expect(loss.dotsFilled).toBe(0);

    const tie = getRoundFeedbackCopy(
      makeRound({
        priceStart: 100,
        priceEnd: 100,
        correct: false,
        points: 0,
        ui: {
          streak: 0,
          streakProgress: 0,
          correctUntilNextMultiplier: 3,
          nextMultiplier: 1,
          nextRoundPoints: 10,
          multiplierJustIncreased: false,
        },
      })
    );
    expect(tie.headline).toContain("قیمت برابر ماند");
  });

  it("generates accurate EndScreen motivational message for personal best, gap, and rank 1", () => {
    const base: FinishSummary = {
      sessionId: "s1",
      nickname: "علی",
      status: "finished",
      finalScore: 40,
      finishedAt: new Date().toISOString(),
      rank: 2,
      totalFinished: 5,
      nextRank: 1,
      pointsToNextRank: 20,
      previousBestScore: 30,
      isPersonalBest: true,
      summary: { correctCount: 3, resolvedCount: 4 },
      leaderboard: [],
    };

    expect(getEndScreenMotivationalCopy(base)).toBe("رکورد جدید خودت!");
    expect(
      getEndScreenMotivationalCopy({ ...base, isPersonalBest: false })
    ).toBe("فقط 20 امتیاز تا رتبه 1");
    expect(
      getEndScreenMotivationalCopy({
        ...base,
        isPersonalBest: false,
        rank: 1,
        nextRank: null,
        pointsToNextRank: null,
      })
    ).toBe("در صدر جدول ایستادی!");
  });

  it("computes replay target progress metadata for next rank, personal best, and chasing self", () => {
    const base: FinishSummary = {
      sessionId: "s1",
      nickname: "علی",
      status: "finished",
      finalScore: 40,
      finishedAt: new Date().toISOString(),
      rank: 2,
      totalFinished: 5,
      nextRank: 1,
      pointsToNextRank: 20,
      previousBestScore: 30,
      isPersonalBest: true,
      summary: { correctCount: 3, resolvedCount: 4 },
      leaderboard: [],
    };

    const nextRankMeta = getReplayTargetMeta(base);
    expect(nextRankMeta.kind).toBe("nextRank");
    expect(nextRankMeta.label).toBe("فقط 20 امتیاز تا رتبه 1");
    expect(nextRankMeta.progressPercent).toBe(67);

    const pbMeta = getReplayTargetMeta({
      ...base,
      rank: 1,
      nextRank: null,
      pointsToNextRank: null,
    });
    expect(pbMeta.kind).toBe("personalBest");
    expect(pbMeta.progressPercent).toBe(100);

    const chaseSelfMeta = getReplayTargetMeta({
      ...base,
      finalScore: 20,
      previousBestScore: 50,
      isPersonalBest: false,
      nextRank: null,
      pointsToNextRank: null,
    });
    expect(chaseSelfMeta.kind).toBe("chaseSelf");
    expect(chaseSelfMeta.label).toContain("50");
  });
});
