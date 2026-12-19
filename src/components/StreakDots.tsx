"use client";

interface StreakDotsProps {
  filledCount: number; // 0..3
  tone?: "default" | "win" | "loss";
}

export function StreakDots({ filledCount, tone = "default" }: StreakDotsProps) {
  const activeClass =
    tone === "win"
      ? "bg-[#054d28] border-[#054d28]"
      : tone === "loss"
        ? "bg-[#d03238] border-[#d03238]"
        : "bg-[#163300] border-[#163300]";

  return (
    <div
      className="inline-flex items-center gap-1"
      aria-label={`پیشرفت ضریب: ${filledCount} از ۳`}
    >
      {[0, 1, 2].map((index) => {
        const filled = index < filledCount;
        return (
          <span
            key={index}
            className={`h-2 w-4 rounded-full border transition-all duration-200 ${
              filled
                ? activeClass
                : "border-[#0e0f0c]/15 bg-[#0e0f0c]/10"
            }`}
          />
        );
      })}
    </div>
  );
}
