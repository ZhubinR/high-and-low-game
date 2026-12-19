import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as getLeaderboard } from "@/app/api/leaderboard/route";
import { POST as finishSession } from "@/app/api/sessions/[id]/finish/route";
import { POST as submitGuess } from "@/app/api/sessions/[id]/guess/route";
import { GET as getPrices } from "@/app/api/sessions/[id]/prices/route";
import { GET as getRoundResult } from "@/app/api/sessions/[id]/rounds/[rid]/route";
import { POST as createSession } from "@/app/api/sessions/route";
import { getPriceAtTick } from "@/lib/game/prices";
import { isGuessCorrect } from "@/lib/game/rules";
import { prisma } from "@/lib/prisma";
import { resetRateLimits } from "@/lib/rate-limit";

const createdSessionIds: string[] = [];

function jsonRequest(url: string, method: string, body?: unknown, ip = "10.0.0.1") {
  return new Request(url, {
    method,
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": ip,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function getRequest(url: string, ip = "10.0.0.1") {
  return new Request(url, {
    method: "GET",
    headers: { "x-forwarded-for": ip },
  });
}

beforeEach(() => {
  resetRateLimits();
});

afterEach(async () => {
  if (createdSessionIds.length > 0) {
    const sessions = await prisma.session.findMany({
      where: { id: { in: createdSessionIds } },
      select: { playerId: true },
    });
    const playerIds = sessions.map((s) => s.playerId);
    await prisma.session.deleteMany({
      where: { id: { in: createdSessionIds } },
    });
    if (playerIds.length > 0) {
      await prisma.player.deleteMany({
        where: { id: { in: playerIds } },
      });
    }
    createdSessionIds.length = 0;
  }
});

describe("API integration and anti-cheat", () => {
  it("runs a complete session lifecycle without exposing seed", async () => {
    const createRes = await createSession(
      jsonRequest("http://localhost/api/sessions", "POST", {
        nickname: "تست_بازیکن",
      })
    );
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    createdSessionIds.push(created.sessionId);

    expect(created.seed).toBeUndefined();
    expect(created.nickname).toBe("تست_بازیکن");
    expect(created.ticks.length).toBeGreaterThan(1);
    expect(created.ticks[created.ticks.length - 1].tick).toBe(0);

    // Move startedAt 2s back so tick is 8 and check /prices only returns up to currentTick
    const dbSession = await prisma.session.findUniqueOrThrow({
      where: { id: created.sessionId },
    });
    await prisma.session.update({
      where: { id: created.sessionId },
      data: { startedAt: new Date(Date.now() - 2000) },
    });

    const pricesRes = await getPrices(
      getRequest(`http://localhost/api/sessions/${created.sessionId}/prices?since=0`),
      { params: Promise.resolve({ id: created.sessionId }) }
    );
    expect(pricesRes.status).toBe(200);
    const pricesData = await pricesRes.json();
    expect(pricesData.currentTick).toBeGreaterThanOrEqual(8);
    expect(pricesData.currentTick).toBeLessThanOrEqual(10);
    expect(
      pricesData.ticks.every((t: { tick: number }) => t.tick > 0 && t.tick <= pricesData.currentTick)
    ).toBe(true);

    // Pick guaranteed winning direction using DB seed (server-side check)
    const guessTickEstimate = pricesData.currentTick;
    const startP = getPriceAtTick(dbSession.seed, guessTickEstimate);
    const endP = getPriceAtTick(dbSession.seed, guessTickEstimate + 20);
    const winningDir = endP > startP ? "UP" : "DOWN";

    const guessRes = await submitGuess(
      jsonRequest(
        `http://localhost/api/sessions/${created.sessionId}/guess`,
        "POST",
        { direction: winningDir }
      ),
      { params: Promise.resolve({ id: created.sessionId }) }
    );
    expect(guessRes.status).toBe(201);
    const guessData = await guessRes.json();

    // Pending before 5s passes
    const pendingRes = await getRoundResult(
      getRequest(
        `http://localhost/api/sessions/${created.sessionId}/rounds/${guessData.roundId}`
      ),
      { params: Promise.resolve({ id: created.sessionId, rid: guessData.roundId }) }
    );
    expect(pendingRes.status).toBe(200);
    const pendingData = await pendingRes.json();
    expect(pendingData.status).toBe("pending");

    // Advance startedAt by 6 more seconds so round resolves lazily
    await prisma.session.update({
      where: { id: created.sessionId },
      data: { startedAt: new Date(Date.now() - 8000) },
    });

    const resolvedRes = await getRoundResult(
      getRequest(
        `http://localhost/api/sessions/${created.sessionId}/rounds/${guessData.roundId}`
      ),
      { params: Promise.resolve({ id: created.sessionId, rid: guessData.roundId }) }
    );
    expect(resolvedRes.status).toBe(200);
    const resolvedData = await resolvedRes.json();
    const expectedStart = getPriceAtTick(dbSession.seed, guessData.guessTick);
    const expectedEnd = getPriceAtTick(dbSession.seed, guessData.resolveTick);
    const expectedCorrect = isGuessCorrect(winningDir, expectedStart, expectedEnd);
    expect(resolvedData.status).toBe("resolved");
    expect(resolvedData.priceStart).toBe(expectedStart);
    expect(resolvedData.priceEnd).toBe(expectedEnd);
    expect(resolvedData.correct).toBe(expectedCorrect);
    expect(resolvedData.points).toBe(expectedCorrect ? 10 : 0);
    expect(resolvedData.ui.streak).toBe(expectedCorrect ? 1 : 0);
    expect(resolvedData.ui.totalScore).toBe(expectedCorrect ? 10 : 0);

    // Finish session & check idempotency
    const finish1 = await finishSession(
      jsonRequest(
        `http://localhost/api/sessions/${created.sessionId}/finish`,
        "POST"
      ),
      { params: Promise.resolve({ id: created.sessionId }) }
    );
    expect(finish1.status).toBe(200);
    const finish1Data = await finish1.json();

    const finish2 = await finishSession(
      jsonRequest(
        `http://localhost/api/sessions/${created.sessionId}/finish`,
        "POST"
      ),
      { params: Promise.resolve({ id: created.sessionId }) }
    );
    expect(finish2.status).toBe(200);
    const finish2Data = await finish2.json();
    expect(finish2Data.finalScore).toBe(finish1Data.finalScore);
    expect(finish2Data.finishedAt).toBe(finish1Data.finishedAt);

    // Leaderboard includes finished session and never leaks seed
    const lbRes = await getLeaderboard(
      getRequest("http://localhost/api/leaderboard")
    );
    expect(lbRes.status).toBe(200);
    const lbData = await lbRes.json();
    expect(Array.isArray(lbData.leaderboard)).toBe(true);
    expect(
      lbData.leaderboard.every(
        (row: Record<string, unknown>) => row.seed === undefined
      )
    ).toBe(true);
  });

  it("blocks duplicate active guess, post-55s guess, and invalid inputs", async () => {
    const badCreate = await createSession(
      jsonRequest("http://localhost/api/sessions", "POST", { nickname: "   " })
    );
    expect(badCreate.status).toBe(400);

    const res = await createSession(
      jsonRequest("http://localhost/api/sessions", "POST", { nickname: "ناظر" })
    );
    const { sessionId } = await res.json();
    createdSessionIds.push(sessionId);

    const badDir = await submitGuess(
      jsonRequest(`http://localhost/api/sessions/${sessionId}/guess`, "POST", {
        direction: "FLAT",
      }),
      { params: Promise.resolve({ id: sessionId }) }
    );
    expect(badDir.status).toBe(400);

    const firstGuess = await submitGuess(
      jsonRequest(`http://localhost/api/sessions/${sessionId}/guess`, "POST", {
        direction: "UP",
      }),
      { params: Promise.resolve({ id: sessionId }) }
    );
    expect(firstGuess.status).toBe(201);

    // Concurrent/duplicate guess while round is active -> 409
    const dupGuess = await submitGuess(
      jsonRequest(`http://localhost/api/sessions/${sessionId}/guess`, "POST", {
        direction: "DOWN",
      }),
      { params: Promise.resolve({ id: sessionId }) }
    );
    expect(dupGuess.status).toBe(409);

    // Resolve round and move time past 55s -> 409
    const { roundId } = await firstGuess.json();
    await prisma.round.update({
      where: { id: roundId },
      data: { resolvedAt: new Date(), correct: false, points: 0, multiplier: 1, priceEnd: 100 },
    });
    await prisma.session.update({
      where: { id: sessionId },
      data: { startedAt: new Date(Date.now() - 56_000) },
    });

    const lateGuess = await submitGuess(
      jsonRequest(`http://localhost/api/sessions/${sessionId}/guess`, "POST", {
        direction: "UP",
      }),
      { params: Promise.resolve({ id: sessionId }) }
    );
    expect(lateGuess.status).toBe(409);
    const lateErr = await lateGuess.json();
    expect(lateErr.error.code).toBe("GUESS_WINDOW_CLOSED");
  });

  it("enforces in-memory rate limit (429)", async () => {
    const ip = "192.0.2.55";
    let got429 = false;
    for (let i = 0; i < 12; i++) {
      const r = await getLeaderboard(
        getRequest("http://localhost/api/leaderboard", ip)
      );
      if (r.status === 429) {
        got429 = true;
        break;
      }
    }
    expect(got429).toBe(true);
  });

  it("awards x2 multiplier after 3 consecutive wins and marks personal best", async () => {
    // First finished session with score 0
    const s1Res = await createSession(
      jsonRequest("http://localhost/api/sessions", "POST", { nickname: "قهرمان" }, "10.0.1.1")
    );
    const s1 = await s1Res.json();
    createdSessionIds.push(s1.sessionId);
    await finishSession(
      jsonRequest(`http://localhost/api/sessions/${s1.sessionId}/finish`, "POST", undefined, "10.0.1.1"),
      { params: Promise.resolve({ id: s1.sessionId }) }
    );

    // Second session for same nickname with 4 consecutive winning rounds
    const s2Res = await createSession(
      jsonRequest("http://localhost/api/sessions", "POST", { nickname: "قهرمان" }, "10.0.1.2")
    );
    const s2 = await s2Res.json();
    createdSessionIds.push(s2.sessionId);

    const dbS2 = await prisma.session.findUniqueOrThrow({ where: { id: s2.sessionId } });
    // Choose a deterministic seed where each of 4 rounds has non-zero delta
    const fixedSeed = 424242;
    await prisma.session.update({
      where: { id: s2.sessionId },
      data: { seed: fixedSeed },
    });

    let lastResolved;
    for (let i = 0; i < 4; i++) {
      const guessSec = i * 6;
      const startTick = guessSec * 4;
      const pStart = getPriceAtTick(fixedSeed, startTick);
      const pEnd = getPriceAtTick(fixedSeed, startTick + 20);
      expect(pEnd).not.toBe(pStart);
      const dir = pEnd > pStart ? "UP" : "DOWN";

      await prisma.session.update({
        where: { id: s2.sessionId },
        data: { startedAt: new Date(Date.now() - guessSec * 1000) },
      });

      const gRes = await submitGuess(
        jsonRequest(`http://localhost/api/sessions/${s2.sessionId}/guess`, "POST", { direction: dir }, "10.0.1.3"),
        { params: Promise.resolve({ id: s2.sessionId }) }
      );
      expect(gRes.status).toBe(201);
      const gData = await gRes.json();

      await prisma.session.update({
        where: { id: s2.sessionId },
        data: { startedAt: new Date(Date.now() - (guessSec + 6) * 1000) },
      });

      const rRes = await getRoundResult(
        getRequest(`http://localhost/api/sessions/${s2.sessionId}/rounds/${gData.roundId}`, "10.0.1.3"),
        { params: Promise.resolve({ id: s2.sessionId, rid: gData.roundId }) }
      );
      lastResolved = await rRes.json();
      expect(lastResolved.correct).toBe(true);
    }

    expect(lastResolved?.multiplier).toBe(2);
    expect(lastResolved?.points).toBe(20);
    expect(lastResolved?.ui.totalScore).toBe(50);

    const f2Res = await finishSession(
      jsonRequest(`http://localhost/api/sessions/${s2.sessionId}/finish`, "POST", undefined, "10.0.1.4"),
      { params: Promise.resolve({ id: s2.sessionId }) }
    );
    const f2Data = await f2Res.json();
    expect(f2Data.finalScore).toBe(50);
    expect(f2Data.isPersonalBest).toBe(true);
    expect(dbS2.id).toBe(s2.sessionId);
  });
});
