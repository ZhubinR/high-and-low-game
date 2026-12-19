import { z } from "zod";
import { TOTAL_TICKS, WARMUP_TICKS } from "./game/constants";

export const createSessionSchema = z.object({
  nickname: z
    .string()
    .trim()
    .min(1, "لطفاً یک نام مستعار وارد کنید.")
    .max(30, "نام مستعار نباید بیشتر از ۳۰ کاراکتر باشد."),
});

export const guessSchema = z.object({
  direction: z.enum(["UP", "DOWN"], {
    error: "جهت پیش‌بینی باید UP یا DOWN باشد.",
  }),
});

export const pricesQuerySchema = z.object({
  since: z.coerce
    .number()
    .int()
    .min(-WARMUP_TICKS - 1)
    .max(TOTAL_TICKS)
    .optional(),
});
