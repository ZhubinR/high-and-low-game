import { NextResponse } from "next/server";
import { checkLimit } from "./rate-limit";

export function apiError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim() || "unknown";
  }
  return request.headers.get("x-real-ip")?.trim() || "local";
}

export function enforceRateLimit(
  request: Request,
  sessionId?: string
): NextResponse | null {
  const ip = getClientIp(request);
  const ipAllowed = checkLimit(`ip:${ip}`);
  const sessionAllowed = sessionId ? checkLimit(`session:${sessionId}`) : true;

  if (!ipAllowed || !sessionAllowed) {
    return apiError(
      429,
      "RATE_LIMITED",
      "تعداد درخواست‌ها زیاد است. کمی صبر کنید."
    );
  }
  return null;
}

export async function readJsonBody(request: Request): Promise<unknown | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
