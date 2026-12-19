import { NextResponse } from "next/server";
import { getTopLeaderboard } from "@/lib/game-db";
import { enforceRateLimit } from "@/lib/http";

export async function GET(request: Request) {
  const limited = enforceRateLimit(request);
  if (limited) return limited;

  const leaderboard = await getTopLeaderboard(10);
  return NextResponse.json({ leaderboard });
}
