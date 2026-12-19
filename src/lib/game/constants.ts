export const GAME_DURATION_SECONDS = 60;
export const GUESS_CUTOFF_SECONDS = 55;
export const ROUND_DURATION_SECONDS = 5;
export const TICKS_PER_SECOND = 4;

export const MS_PER_TICK = 1000 / TICKS_PER_SECOND;
export const GAME_DURATION_MS = GAME_DURATION_SECONDS * 1000;
export const GUESS_CUTOFF_MS = GUESS_CUTOFF_SECONDS * 1000;

export const TOTAL_TICKS = GAME_DURATION_SECONDS * TICKS_PER_SECOND; // 240
export const ROUND_TICKS = ROUND_DURATION_SECONDS * TICKS_PER_SECOND; // 20
export const MAX_GUESS_TICK = GUESS_CUTOFF_SECONDS * TICKS_PER_SECOND; // 220
export const WARMUP_TICKS = 16; // 4s pre-start chart context (-16..0)

export const INITIAL_PRICE = 100;
export const MIN_PRICE = 10;

export const BASE_POINTS = 10;
export const STREAK_STEP = 3;
