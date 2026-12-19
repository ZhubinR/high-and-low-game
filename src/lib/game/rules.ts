import {
  BASE_POINTS,
  GAME_DURATION_MS,
  GUESS_CUTOFF_MS,
  MAX_GUESS_TICK,
  MS_PER_TICK,
  ROUND_TICKS,
  STREAK_STEP,
} from "./constants";
import { getTickAtTime } from "./prices";

export type Direction = "UP" | "DOWN";

export class GameRuleError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getMultiplier(streak: number): number {
  return 1 + Math.floor(Math.max(0, streak) / STREAK_STEP);
}

export function isGuessCorrect(
  direction: Direction,
  priceStart: number,
  priceEnd: number
): boolean {
  // Tie counts as wrong by rule.
  if (priceEnd === priceStart) {
    return false;
  }
  return direction === "UP" ? priceEnd > priceStart : priceEnd < priceStart;
}

export interface RoundEvaluation {
  correct: boolean;
  multiplier: number;
  points: number;
  streakAfter: number;
  nextMultiplier: number;
  nextRoundPoints: number;
  streakProgress: number;
  multiplierJustIncreased: boolean;
  correctUntilNextMultiplier: number;
}

export function evaluateRound(input: {
  direction: Direction;
  priceStart: number;
  priceEnd: number;
  streakBefore: number;
}): RoundEvaluation {
  const multiplier = getMultiplier(input.streakBefore);
  const correct = isGuessCorrect(input.direction, input.priceStart, input.priceEnd);
  const points = correct ? BASE_POINTS * multiplier : 0;
  const streakAfter = correct ? input.streakBefore + 1 : 0;
  const nextMultiplier = getMultiplier(streakAfter);
  const streakProgress = streakAfter % STREAK_STEP;

  return {
    correct,
    multiplier,
    points,
    streakAfter,
    nextMultiplier,
    nextRoundPoints: BASE_POINTS * nextMultiplier,
    streakProgress,
    multiplierJustIncreased: correct && nextMultiplier > multiplier,
    correctUntilNextMultiplier: STREAK_STEP - streakProgress,
  };
}

export interface ResolvedRoundLike {
  correct: boolean | null;
  points: number | null;
  resolvedAt: Date | null;
}

export interface SessionSummary {
  totalScore: number;
  streak: number;
  multiplier: number;
  nextRoundPoints: number;
  streakProgress: number;
  correctUntilNextMultiplier: number;
  correctCount: number;
  resolvedCount: number;
}

export function summarizeRounds(rounds: ResolvedRoundLike[]): SessionSummary {
  let totalScore = 0;
  let streak = 0;
  let correctCount = 0;
  let resolvedCount = 0;

  for (const round of rounds) {
    if (!round.resolvedAt) continue;
    resolvedCount++;
    totalScore += round.points ?? 0;
    if (round.correct) {
      correctCount++;
      streak++;
    } else {
      streak = 0;
    }
  }

  const multiplier = getMultiplier(streak);
  const streakProgress = streak % STREAK_STEP;

  return {
    totalScore,
    streak,
    multiplier,
    nextRoundPoints: BASE_POINTS * multiplier,
    streakProgress,
    correctUntilNextMultiplier: STREAK_STEP - streakProgress,
    correctCount,
    resolvedCount,
  };
}

export function computeFinalScore(rounds: ResolvedRoundLike[]): number {
  return rounds.reduce((sum, r) => sum + (r.resolvedAt ? (r.points ?? 0) : 0), 0);
}

export interface CanGuessInput {
  status: string;
  startedAt: Date;
  now: Date;
  hasActiveRound: boolean;
  direction: string;
}

export interface ValidatedGuessWindow {
  direction: Direction;
  guessTick: number;
  resolveTick: number;
  resolveAt: Date;
}

/**
 * Central anti-cheat guard: verifies session state, 55s/60s server time bounds,
 * single-active-round constraint, and direction validity.
 */
export function assertCanGuess(input: CanGuessInput): ValidatedGuessWindow {
  if (input.status !== "active") {
    throw new GameRuleError(
      409,
      "SESSION_FINISHED",
      "این دست بازی به پایان رسیده است."
    );
  }

  const elapsedMs = input.now.getTime() - input.startedAt.getTime();
  if (elapsedMs < 0) {
    throw new GameRuleError(
      409,
      "SESSION_NOT_STARTED",
      "جلسه بازی هنوز شروع نشده است."
    );
  }
  if (elapsedMs >= GAME_DURATION_MS) {
    throw new GameRuleError(
      409,
      "SESSION_EXPIRED",
      "زمان ۶۰ ثانیه‌ای بازی به پایان رسیده است."
    );
  }
  if (elapsedMs > GUESS_CUTOFF_MS) {
    throw new GameRuleError(
      409,
      "GUESS_WINDOW_CLOSED",
      "پس از ثانیه ۵۵ امکان ثبت پیش‌بینی جدید وجود ندارد."
    );
  }
  if (input.hasActiveRound) {
    throw new GameRuleError(
      409,
      "ACTIVE_ROUND_EXISTS",
      "یک پیش‌بینی فعال در حال بررسی است."
    );
  }
  if (input.direction !== "UP" && input.direction !== "DOWN") {
    throw new GameRuleError(
      400,
      "INVALID_DIRECTION",
      "جهت پیش‌بینی باید UP یا DOWN باشد."
    );
  }

  const guessTick = Math.min(getTickAtTime(input.startedAt, input.now), MAX_GUESS_TICK);
  const resolveTick = guessTick + ROUND_TICKS;
  const resolveAt = new Date(input.startedAt.getTime() + resolveTick * MS_PER_TICK);

  return {
    direction: input.direction,
    guessTick,
    resolveTick,
    resolveAt,
  };
}
