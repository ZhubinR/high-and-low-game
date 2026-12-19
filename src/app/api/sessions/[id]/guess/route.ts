import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPriceAtTick } from "@/lib/game/prices";
import { assertCanGuess, GameRuleError } from "@/lib/game/rules";
import { apiError, enforceRateLimit, readJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { guessSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const limited = enforceRateLimit(request, id);
  if (limited) return limited;

  const body = await readJsonBody(request);
  const parsed = guessSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      400,
      "INVALID_INPUT",
      parsed.error.issues[0]?.message ?? "جهت پیش‌بینی نامعتبر است."
    );
  }

  const session = await prisma.session.findUnique({
    where: { id },
    include: {
      rounds: {
        where: { resolvedAt: null },
        take: 1,
      },
      _count: {
        select: { rounds: true },
      },
    },
  });

  if (!session) {
    return apiError(404, "SESSION_NOT_FOUND", "جلسه بازی پیدا نشد.");
  }

  const now = new Date();
  let validated;
  try {
    validated = assertCanGuess({
      status: session.status,
      startedAt: session.startedAt,
      now,
      hasActiveRound: session.rounds.length > 0,
      direction: parsed.data.direction,
    });
  } catch (err) {
    if (err instanceof GameRuleError) {
      return apiError(err.status, err.code, err.message);
    }
    throw err;
  }

  const priceStart = getPriceAtTick(session.seed, validated.guessTick);
  const index = session._count.rounds + 1;

  try {
    const round = await prisma.round.create({
      data: {
        sessionId: session.id,
        index,
        direction: validated.direction,
        guessTick: validated.guessTick,
        resolveTick: validated.resolveTick,
        priceStart,
      },
    });

    return NextResponse.json(
      {
        roundId: round.id,
        index: round.index,
        direction: round.direction,
        guessTick: round.guessTick,
        resolveTick: round.resolveTick,
        resolveAt: validated.resolveAt.toISOString(),
        priceStart: round.priceStart,
      },
      { status: 201 }
    );
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return apiError(
        409,
        "ACTIVE_ROUND_EXISTS",
        "درخواست تکراری برای این راند ثبت شده است."
      );
    }
    throw err;
  }
}
