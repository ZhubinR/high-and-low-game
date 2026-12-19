import { NextResponse } from "next/server";
import {
  GAME_DURATION_MS,
  GUESS_CUTOFF_MS,
  MS_PER_TICK,
  WARMUP_TICKS,
} from "@/lib/game/constants";
import { getPriceRange, getTickAtTime } from "@/lib/game/prices";
import { apiError, enforceRateLimit } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { pricesQuerySchema } from "@/lib/validation";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const limited = enforceRateLimit(request, id);
  if (limited) return limited;

  const url = new URL(request.url);
  const rawSince = url.searchParams.get("since");
  const parsed = pricesQuerySchema.safeParse({
    since: rawSince ?? undefined,
  });
  if (!parsed.success) {
    return apiError(400, "INVALID_INPUT", "پارامتر since نامعتبر است.");
  }

  const session = await prisma.session.findUnique({
    where: { id },
    include: {
      rounds: {
        where: { resolvedAt: null },
        orderBy: { index: "desc" },
        take: 1,
      },
    },
  });

  if (!session) {
    return apiError(404, "SESSION_NOT_FOUND", "جلسه بازی پیدا نشد.");
  }

  const now = new Date();
  const elapsedMs = Math.max(0, now.getTime() - session.startedAt.getTime());
  const currentTick = getTickAtTime(session.startedAt, now);
  const remainingMs =
    session.status === "finished"
      ? 0
      : Math.max(0, GAME_DURATION_MS - elapsedMs);

  const sinceTick = parsed.data.since ?? -WARMUP_TICKS - 1;
  const ticks = getPriceRange(session.seed, sinceTick + 1, currentTick);

  const active = session.status === "active" ? session.rounds[0] ?? null : null;
  const activeRound = active
    ? {
        id: active.id,
        index: active.index,
        direction: active.direction,
        guessTick: active.guessTick,
        resolveTick: active.resolveTick,
        resolveAt: new Date(
          session.startedAt.getTime() + active.resolveTick * MS_PER_TICK
        ).toISOString(),
        priceStart: active.priceStart,
        readyToResolve: currentTick >= active.resolveTick,
      }
    : null;

  const canGuess =
    session.status === "active" &&
    !activeRound &&
    elapsedMs <= GUESS_CUTOFF_MS &&
    elapsedMs < GAME_DURATION_MS;

  return NextResponse.json({
    sessionId: session.id,
    status: session.status,
    currentTick,
    remainingMs,
    canGuess,
    ticks,
    activeRound,
  });
}
