import { describe, expect, it } from "vitest";
import {
  GAME_DURATION_SECONDS,
  GUESS_CUTOFF_SECONDS,
  MAX_GUESS_TICK,
  ROUND_TICKS,
  TOTAL_TICKS,
  WARMUP_TICKS,
} from "@/lib/game/constants";
import { getPriceAtTick, getPriceRange, getTickAtTime } from "@/lib/game/prices";
import {
  assertCanGuess,
  computeFinalScore,
  evaluateRound,
  GameRuleError,
  getMultiplier,
  isGuessCorrect,
  summarizeRounds,
} from "@/lib/game/rules";

describe("game constants and deterministic prices", () => {
  it("matches exact game timing rules", () => {
    expect(GAME_DURATION_SECONDS).toBe(60);
    expect(GUESS_CUTOFF_SECONDS).toBe(55);
    expect(TOTAL_TICKS).toBe(240);
    expect(ROUND_TICKS).toBe(20);
    expect(MAX_GUESS_TICK).toBe(220);
  });

  it("produces identical price series for the same seed", () => {
    const a = getPriceRange(123456, -WARMUP_TICKS, TOTAL_TICKS);
    const b = getPriceRange(123456, -WARMUP_TICKS, TOTAL_TICKS);
    const c = getPriceRange(999999, -WARMUP_TICKS, TOTAL_TICKS);

    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(a[0].tick).toBe(-WARMUP_TICKS);
    expect(a[a.length - 1].tick).toBe(TOTAL_TICKS);
    expect(getPriceAtTick(123456, 42)).toBe(
      a.find((point) => point.tick === 42)?.price
    );
  });

  it("computes server ticks at 4 ticks/sec clamped to [0, 240]", () => {
    const start = new Date("2026-01-01T00:00:00.000Z");
    expect(getTickAtTime(start, new Date(start.getTime() - 500))).toBe(0);
    expect(getTickAtTime(start, new Date(start.getTime() + 0))).toBe(0);
    expect(getTickAtTime(start, new Date(start.getTime() + 250))).toBe(1);
    expect(getTickAtTime(start, new Date(start.getTime() + 5000))).toBe(20);
    expect(getTickAtTime(start, new Date(start.getTime() + 65000))).toBe(240);
  });
});

describe("scoring, streak, multiplier, and tie rule", () => {
  it("treats ties as wrong for both UP and DOWN", () => {
    expect(isGuessCorrect("UP", 100, 100)).toBe(false);
    expect(isGuessCorrect("DOWN", 100, 100)).toBe(false);
    expect(isGuessCorrect("UP", 100, 100.01)).toBe(true);
    expect(isGuessCorrect("DOWN", 100, 99.99)).toBe(true);
  });

  it("computes multiplier steps every 3 consecutive wins", () => {
    expect(getMultiplier(0)).toBe(1);
    expect(getMultiplier(1)).toBe(1);
    expect(getMultiplier(2)).toBe(1);
    expect(getMultiplier(3)).toBe(2);
    expect(getMultiplier(5)).toBe(2);
    expect(getMultiplier(6)).toBe(3);
  });

  it("scores 3 consecutive wins, a miss resetting streak, and mixed rounds", () => {
    const rounds: Array<{
      direction: "UP" | "DOWN";
      start: number;
      end: number;
    }> = [
      { direction: "UP", start: 100, end: 101 }, // win 1 -> +10 (streak 1, next x1)
      { direction: "DOWN", start: 101, end: 99 }, // win 2 -> +10 (streak 2, next x1)
      { direction: "UP", start: 99, end: 102 }, // win 3 -> +10 (streak 3, next x2!)
      { direction: "UP", start: 102, end: 105 }, // win 4 -> +20 (streak 4, next x2)
      { direction: "UP", start: 105, end: 105 }, // tie=loss -> +0 (streak 0, next x1)
      { direction: "DOWN", start: 105, end: 104 }, // win after loss -> +10 (streak 1)
    ];

    let streak = 0;
    const evaluated = rounds.map((r) => {
      const res = evaluateRound({
        direction: r.direction,
        priceStart: r.start,
        priceEnd: r.end,
        streakBefore: streak,
      });
      streak = res.streakAfter;
      return res;
    });

    expect(evaluated.map((e) => e.points)).toEqual([10, 10, 10, 20, 0, 10]);
    expect(evaluated[2].multiplierJustIncreased).toBe(true);
    expect(evaluated[2].nextMultiplier).toBe(2);
    expect(evaluated[4].correct).toBe(false);
    expect(evaluated[4].nextMultiplier).toBe(1);

    const summary = summarizeRounds(
      evaluated.map((e) => ({
        correct: e.correct,
        points: e.points,
        resolvedAt: new Date(),
      }))
    );
    expect(summary.totalScore).toBe(60);
    expect(summary.streak).toBe(1);
    expect(summary.multiplier).toBe(1);
    expect(summary.nextRoundPoints).toBe(10);
    expect(summary.correctCount).toBe(5);
    expect(computeFinalScore([{ correct: true, points: 30, resolvedAt: new Date() }, { correct: null, points: null, resolvedAt: null }])).toBe(30);
  });
});

describe("assertCanGuess anti-cheat guard", () => {
  const start = new Date("2026-01-01T00:00:00.000Z");

  it("allows guess up to exact 55s cutoff", () => {
    const res = assertCanGuess({
      status: "active",
      startedAt: start,
      now: new Date(start.getTime() + 55_000),
      hasActiveRound: false,
      direction: "UP",
    });
    expect(res.guessTick).toBe(220);
    expect(res.resolveTick).toBe(240);
  });

  it("rejects guess after 55s, after 60s, when active round exists, or when finished", () => {
    expect(() =>
      assertCanGuess({
        status: "active",
        startedAt: start,
        now: new Date(start.getTime() + 55_001),
        hasActiveRound: false,
        direction: "UP",
      })
    ).toThrowError(GameRuleError);

    expect(() =>
      assertCanGuess({
        status: "active",
        startedAt: start,
        now: new Date(start.getTime() + 60_000),
        hasActiveRound: false,
        direction: "DOWN",
      })
    ).toThrowError(/۶۰ ثانیه/);

    expect(() =>
      assertCanGuess({
        status: "active",
        startedAt: start,
        now: new Date(start.getTime() + 10_000),
        hasActiveRound: true,
        direction: "UP",
      })
    ).toThrowError(/فعال/);

    expect(() =>
      assertCanGuess({
        status: "finished",
        startedAt: start,
        now: new Date(start.getTime() + 10_000),
        hasActiveRound: false,
        direction: "UP",
      })
    ).toThrowError(/پایان/);
  });
});
