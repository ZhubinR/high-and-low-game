import { NextResponse } from "next/server";
import { getTickAtTime } from "@/lib/game/prices";
import { computeFinalScore, summarizeRounds } from "@/lib/game/rules";
import { getTopLeaderboard, resolveRoundNow } from "@/lib/game-db";
import { apiError, enforceRateLimit } from "@/lib/http";
import { prisma } from "@/lib/prisma";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const limited = enforceRateLimit(request, id);
  if (limited) return limited;

  let session = await prisma.session.findUnique({
    where: { id },
    include: {
      player: true,
      rounds: { orderBy: { index: "asc" } },
    },
  });

  if (!session) {
    return apiError(404, "SESSION_NOT_FOUND", "جلسه بازی پیدا نشد.");
  }

  const now = new Date();

  if (session.status !== "finished") {
    const currentTick = getTickAtTime(session.startedAt, now);
    const updatedRounds = [...session.rounds];

    for (let i = 0; i < updatedRounds.length; i++) {
      const round = updatedRounds[i];
      if (!round.resolvedAt && currentTick >= round.resolveTick) {
        updatedRounds[i] = await resolveRoundNow(
          session,
          round,
          updatedRounds,
          now
        );
      }
    }

    // Anti-cheat: recompute finalScore directly from Round rows in DB.
    const computedScore = computeFinalScore(updatedRounds);

    await prisma.session.updateMany({
      where: { id: session.id, status: "active" },
      data: {
        status: "finished",
        finishedAt: now,
        finalScore: computedScore,
      },
    });

    const refreshed = await prisma.session.findUnique({
      where: { id: session.id },
      include: {
        player: true,
        rounds: { orderBy: { index: "asc" } },
      },
    });
    if (refreshed) {
      session = refreshed;
    }
  }

  const finalScore = computeFinalScore(session.rounds);
  const finishedAt = session.finishedAt ?? now;
  const summary = summarizeRounds(session.rounds);

  const [betterCount, totalFinished, nextTier, previousBest, leaderboard] =
    await Promise.all([
      prisma.session.count({
        where: {
          status: "finished",
          OR: [
            { finalScore: { gt: finalScore } },
            { finalScore, finishedAt: { lt: finishedAt } },
          ],
        },
      }),
      prisma.session.count({
        where: { status: "finished" },
      }),
      prisma.session.findFirst({
        where: {
          status: "finished",
          finalScore: { gt: finalScore },
        },
        orderBy: [{ finalScore: "asc" }, { finishedAt: "desc" }],
        select: { finalScore: true, finishedAt: true },
      }),
      prisma.session.findFirst({
        where: {
          status: "finished",
          id: { not: session.id },
          player: { nickname: session.player.nickname },
        },
        orderBy: { finalScore: "desc" },
        select: { finalScore: true },
      }),
      getTopLeaderboard(10),
    ]);

  let nextRank: number | null = null;
  let pointsToNextRank: number | null = null;

  if (nextTier && nextTier.finalScore !== null && nextTier.finishedAt) {
    const aheadOfTarget = await prisma.session.count({
      where: {
        status: "finished",
        OR: [
          { finalScore: { gt: nextTier.finalScore } },
          {
            finalScore: nextTier.finalScore,
            finishedAt: { lt: nextTier.finishedAt },
          },
        ],
      },
    });
    nextRank = aheadOfTarget + 1;
    pointsToNextRank = nextTier.finalScore - finalScore;
  }

  const rank = betterCount + 1;
  const isPersonalBest =
    previousBest !== null &&
    previousBest.finalScore !== null &&
    finalScore > previousBest.finalScore;

  return NextResponse.json({
    sessionId: session.id,
    nickname: session.player.nickname,
    status: session.status,
    finalScore,
    finishedAt: finishedAt.toISOString(),
    rank,
    totalFinished,
    nextRank,
    pointsToNextRank,
    previousBestScore: previousBest?.finalScore ?? null,
    isPersonalBest,
    summary: {
      correctCount: summary.correctCount,
      resolvedCount: summary.resolvedCount,
    },
    leaderboard,
  });
}
