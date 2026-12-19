import type { Round, Session } from "@prisma/client";
import { getPriceAtTick } from "./game/prices";
import { type Direction, evaluateRound, summarizeRounds } from "./game/rules";
import { prisma } from "./prisma";

export interface LeaderboardEntry {
  rank: number;
  sessionId: string;
  nickname: string;
  finalScore: number;
  finishedAt: string;
}

export async function getTopLeaderboard(limit = 10): Promise<LeaderboardEntry[]> {
  const sessions = await prisma.session.findMany({
    where: {
      status: "finished",
      finalScore: { not: null },
      finishedAt: { not: null },
    },
    orderBy: [{ finalScore: "desc" }, { finishedAt: "asc" }],
    take: limit,
    select: {
      id: true,
      finalScore: true,
      finishedAt: true,
      player: { select: { nickname: true } },
    },
  });

  return sessions.map((s, idx) => ({
    rank: idx + 1,
    sessionId: s.id,
    nickname: s.player.nickname,
    finalScore: s.finalScore ?? 0,
    finishedAt: (s.finishedAt ?? new Date()).toISOString(),
  }));
}

/**
 * Lazily resolves a round once currentTick >= round.resolveTick.
 * Safe against concurrent requests via conditional updateMany.
 */
export async function resolveRoundNow(
  session: Pick<Session, "id" | "seed">,
  round: Round,
  orderedRounds: Round[],
  now: Date
): Promise<Round> {
  if (round.resolvedAt) {
    return round;
  }

  const priorResolved = orderedRounds.filter(
    (r) => r.index < round.index && r.resolvedAt !== null
  );
  const priorSummary = summarizeRounds(priorResolved);

  const priceEnd = getPriceAtTick(session.seed, round.resolveTick);
  const evaluation = evaluateRound({
    direction: round.direction as Direction,
    priceStart: round.priceStart,
    priceEnd,
    streakBefore: priorSummary.streak,
  });

  const updated = await prisma.round.updateMany({
    where: { id: round.id, resolvedAt: null },
    data: {
      priceEnd,
      correct: evaluation.correct,
      multiplier: evaluation.multiplier,
      points: evaluation.points,
      resolvedAt: now,
    },
  });

  if (updated.count === 0) {
    const fresh = await prisma.round.findUnique({ where: { id: round.id } });
    if (fresh) return fresh;
  }

  return {
    ...round,
    priceEnd,
    correct: evaluation.correct,
    multiplier: evaluation.multiplier,
    points: evaluation.points,
    resolvedAt: now,
  };
}
