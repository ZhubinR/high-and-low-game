import {
  INITIAL_PRICE,
  MIN_PRICE,
  TICKS_PER_SECOND,
  TOTAL_TICKS,
  WARMUP_TICKS,
} from "./constants";

export interface PriceTick {
  tick: number;
  price: number;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundPrice(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Computes the current game tick (clamped to [0, TOTAL_TICKS]) from server timestamps.
 */
export function getTickAtTime(startedAt: Date, now: Date): number {
  const elapsedMs = Math.max(0, now.getTime() - startedAt.getTime());
  return Math.min(TOTAL_TICKS, Math.floor((elapsedMs * TICKS_PER_SECOND) / 1000));
}

/**
 * Generates deterministic prices for ticks in [fromTick, toTick] from a secret seed.
 * Walks from -WARMUP_TICKS so initial chart context is deterministic too.
 */
export function getPriceRange(
  seed: number,
  fromTick: number,
  toTick: number
): PriceTick[] {
  const start = Math.max(-WARMUP_TICKS, fromTick);
  const end = Math.min(TOTAL_TICKS, toTick);
  if (end < start) {
    return [];
  }

  const rand = mulberry32(seed);
  const result: PriceTick[] = [];
  let price = INITIAL_PRICE;

  for (let tick = -WARMUP_TICKS; tick <= end; tick++) {
    if (tick > -WARMUP_TICKS) {
      // Symmetric triangular step keeps 50/50 direction fairness while avoiding flat walks.
      const delta = (rand() - rand()) * 1.4;
      price = Math.max(MIN_PRICE, price + delta);
    }
    if (tick >= start) {
      result.push({ tick, price: roundPrice(price) });
    }
  }

  return result;
}

export function getPriceAtTick(seed: number, tick: number): number {
  const clamped = Math.max(-WARMUP_TICKS, Math.min(TOTAL_TICKS, tick));
  const series = getPriceRange(seed, clamped, clamped);
  return series[0].price;
}
