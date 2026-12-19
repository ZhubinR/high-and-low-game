export type Direction = "UP" | "DOWN";

export interface PriceTick {
  tick: number;
  price: number;
}

export interface ActiveRoundState {
  id: string;
  index: number;
  direction: Direction;
  guessTick: number;
  resolveTick: number;
  resolveAt: string;
  priceStart: number;
  readyToResolve?: boolean;
}

export interface ResolvedRoundData {
  status: "resolved";
  roundId: string;
  index: number;
  direction: Direction;
  guessTick: number;
  resolveTick: number;
  priceStart: number;
  priceEnd: number;
  correct: boolean;
  multiplier: number;
  points: number;
  ui: {
    totalScore: number;
    streak: number;
    nextMultiplier: number;
    nextRoundPoints: number;
    streakProgress: number;
    correctUntilNextMultiplier: number;
    multiplierJustIncreased: boolean;
  };
}

export interface LeaderboardEntry {
  rank: number;
  sessionId: string;
  nickname: string;
  finalScore: number;
  finishedAt: string;
}

export interface FinishSummary {
  sessionId: string;
  nickname: string;
  status: string;
  finalScore: number;
  finishedAt: string;
  rank: number;
  totalFinished: number;
  nextRank: number | null;
  pointsToNextRank: number | null;
  previousBestScore: number | null;
  isPersonalBest: boolean;
  summary: {
    correctCount: number;
    resolvedCount: number;
  };
  leaderboard: LeaderboardEntry[];
}
