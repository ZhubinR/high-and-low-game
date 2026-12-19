import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  GAME_DURATION_MS,
  GAME_DURATION_SECONDS,
  GUESS_CUTOFF_SECONDS,
  ROUND_TICKS,
  TICKS_PER_SECOND,
  WARMUP_TICKS,
} from "@/lib/game/constants";
import { getPriceRange } from "@/lib/game/prices";
import { apiError, enforceRateLimit, readJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { createSessionSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const limited = enforceRateLimit(request);
  if (limited) return limited;

  const body = await readJsonBody(request);
  const parsed = createSessionSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      400,
      "INVALID_INPUT",
      parsed.error.issues[0]?.message ?? "ورودی نامعتبر است."
    );
  }

  const seed = crypto.randomInt(1, 2_147_483_647);
  const startedAt = new Date();

  const session = await prisma.session.create({
    data: {
      seed,
      startedAt,
      status: "active",
      player: {
        create: { nickname: parsed.data.nickname },
      },
    },
    include: {
      player: true,
    },
  });

  const ticks = getPriceRange(seed, -WARMUP_TICKS, 0);

  return NextResponse.json(
    {
      sessionId: session.id,
      nickname: session.player.nickname,
      startedAt: session.startedAt.toISOString(),
      durationSeconds: GAME_DURATION_SECONDS,
      guessCutoffSeconds: GUESS_CUTOFF_SECONDS,
      ticksPerSecond: TICKS_PER_SECOND,
      roundTicks: ROUND_TICKS,
      currentTick: 0,
      remainingMs: GAME_DURATION_MS,
      ticks,
    },
    { status: 201 }
  );
}
