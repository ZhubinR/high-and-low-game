"use client";

import type { LeaderboardEntry } from "./types";

interface LeaderboardProps {
  entries: LeaderboardEntry[];
  highlightSessionId?: string;
  compact?: boolean;
}

function getRankBadgeClass(rank: number): string {
  if (rank === 1) return "bg-[#ffd11a] text-[#0e0f0c]";
  if (rank === 2) return "bg-[#e5e7eb] text-[#0e0f0c]";
  if (rank === 3) return "bg-[#ffc091] text-[#0e0f0c]";
  return "bg-[#f4f5f1] text-[#454745]";
}

export function Leaderboard({
  entries,
  highlightSessionId,
  compact = false,
}: LeaderboardProps) {
  const visibleEntries = entries.slice(0, compact ? 5 : 10);

  return (
    <section className="ring-card rounded-3xl bg-white p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-lg text-[#0e0f0c]">
          جدول ۱۰ نفر برتر
        </h2>
        <span className="rounded-full bg-[#f4f5f1] px-2.5 py-0.5 text-xs font-medium text-[#454745]">
          {compact ? "۵ امتیاز برتر" : "بهترین دست‌ها"}
        </span>
      </div>

      {visibleEntries.length === 0 ? (
        <p className="rounded-2xl bg-[#f4f5f1] py-5 text-center text-sm text-[#454745]">
          هنوز رکوردی ثبت نشده است — اولین نفر باشید!
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#0e0f0c]/8">
          <table className="w-full text-right text-sm">
            <thead className="bg-[#f4f5f1] text-xs text-[#454745]">
              <tr>
                <th className="px-3 py-2.5 font-semibold">رتبه</th>
                <th className="px-3 py-2.5 font-semibold">بازیکن</th>
                <th className="px-3 py-2.5 text-left font-semibold">امتیاز</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0e0f0c]/8">
              {visibleEntries.map((entry) => {
                const isCurrent =
                  highlightSessionId !== undefined &&
                  entry.sessionId === highlightSessionId;
                return (
                  <tr
                    key={entry.sessionId}
                    className={
                      isCurrent
                        ? "bg-[#e2f6d5] font-bold text-[#163300]"
                        : "bg-white text-[#0e0f0c]"
                    }
                  >
                    <td className="px-3 py-2.5 tabular-nums">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-extrabold ${getRankBadgeClass(
                          entry.rank
                        )}`}
                      >
                        {entry.rank}
                      </span>
                    </td>
                    <td className="max-w-[160px] truncate px-3 py-2.5 font-medium">
                      {entry.nickname}
                      {isCurrent ? (
                        <span className="mr-2 rounded-full bg-[#9fe870] px-2 py-0.5 text-[11px] font-bold text-[#163300]">
                          شما
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5 text-left font-mono text-base font-extrabold tabular-nums">
                      {entry.finalScore}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
