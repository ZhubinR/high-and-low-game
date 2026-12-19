import { NextResponse } from "next/server";
import { MS_PER_TICK } from "@/lib/game/constants";
import { getTickAtTime } from "@/lib/game/prices";
import { summarizeRounds } from "@/lib/game/rules";
import { resolveRoundNow } from "@/lib/game-db";
import { apiError, enforceRateLimit } from "@/lib/http";
import { prisma } from "@/lib/prisma";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; rid: string }> }
) {
  const { id, rid } = await context.params;
  const limited = enforceRateLimit(request, id);
  if (limited) return limited;

  const session = await prisma.session.findUnique({
    where: { id },
    include: {
      rounds: {
        orderBy: { index: "asc" },
      },
    },
  });

  if (!session) {
    return apiError(404, "SESSION_NOT_FOUND", "جلسه بازی پیدا نشد.");
  }

  const targetRound = session.rounds.find((r) => r.id === rid);
  if (!targetRound) {
    return apiError(404, "ROUND_NOT_FOUND", "راند مورد نظر پیدا نشد.");
  }

  const now = new Date();
  const currentTick = getTickAtTime(session.startedAt, now);
  const resolveAt = new Date(
    session.startedAt.getTime() + targetRound.resolveTick * MS_PER_TICK
  );

  if (!targetRound.resolvedAt && currentTick < targetRound.resolveTick) {
    return NextResponse.json({
      status: "pending",
      roundId: targetRound.id,
      index: targetRound.index,
      direction: targetRound.direction,
      guessTick: targetRound.guessTick,
      resolveTick: targetRound.resolveTick,
      resolveAt: resolveAt.toISOString(),
      remainingMs: Math.max(0, resolveAt.getTime() - now.getTime()),
    });
  }

  const resolvedRound = await resolveRoundNow(
    session,
    targetRound,
    session.rounds,
    now
  );

  const orderedWithTarget = session.rounds.map((r) =>
    r.id === resolvedRound.id ? resolvedRound : r
  );
  const priorSummary = summarizeRounds(
    orderedWithTarget.filter((r) => r.index < resolvedRound.index)
  );
  const currentSummary = summarizeRounds(
    orderedWithTarget.filter((r) => r.index <= resolvedRound.index)
  );

  return NextResponse.json({
    status: "resolved",
    roundId: resolvedRound.id,
    index: resolvedRound.index,
    direction: resolvedRound.direction,
    guessTick: resolvedRound.guessTick,
    resolveTick: resolvedRound.resolveTick,
    resolveAt: resolveAt.toISOString(),
    priceStart: resolvedRound.priceStart,
    priceEnd: resolvedRound.priceEnd,
    correct: resolvedRound.correct,
    multiplier: resolvedRound.multiplier,
    points: resolvedRound.points,
    resolvedAt: (resolvedRound.resolvedAt ?? now).toISOString(),
    ui: {
      totalScore: currentSummary.totalScore,
      streak: currentSummary.streak,
      nextMultiplier: currentSummary.multiplier,
      nextRoundPoints: currentSummary.nextRoundPoints,
      streakProgress: currentSummary.streakProgress,
      correctUntilNextMultiplier: currentSummary.correctUntilNextMultiplier,
      multiplierJustIncreased:
        Boolean(resolvedRound.correct) &&
        currentSummary.multiplier > priorSummary.multiplier,
    },
  });
}
