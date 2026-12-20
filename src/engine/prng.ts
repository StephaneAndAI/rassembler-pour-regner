/**
 * Pure, deterministic, serializable PRNG (Mulberry32).
 * Zero dependency on Math.random() so every game state & save file is 100% reproducible.
 */
export interface PrngResult<T> {
  value: T;
  nextState: number;
}

export function normalizeSeed(seed: number): number {
  if (!Number.isFinite(seed)) {
    return 0x6d2b79f5;
  }
  const n = Math.trunc(seed) >>> 0;
  return n === 0 ? 0x6d2b79f5 : n;
}

/**
 * Deterministically parses a numeric or string seed (such as URL `?seed=2027` or `?seed=campagne`)
 * into a non-zero 32-bit unsigned PRNG seed using FNV-1a hashing for non-numeric strings.
 */
export function parseSeed(raw: string | number | null | undefined, fallback = 2027): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return normalizeSeed(raw);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      return normalizeSeed(fallback);
    }
    if (/^-?\d+$/.test(trimmed)) {
      const parsed = Number(trimmed);
      if (Number.isSafeInteger(parsed)) {
        return normalizeSeed(parsed);
      }
    }
    let hash = 2166136261;
    for (let i = 0; i < trimmed.length; i += 1) {
      hash ^= trimmed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return normalizeSeed(hash >>> 0);
  }
  return normalizeSeed(fallback);
}

export function nextFloat(state: number): PrngResult<number> {
  let t = (state + 0x6d2b79f5) | 0;
  const nextState = t >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextState };
}

export function nextInt(
  state: number,
  minInclusive: number,
  maxInclusive: number,
): PrngResult<number> {
  if (!Number.isFinite(minInclusive) || !Number.isFinite(maxInclusive)) {
    throw new RangeError('nextInt requires finite minInclusive and maxInclusive bounds');
  }
  const lo = Math.min(Math.trunc(minInclusive), Math.trunc(maxInclusive));
  const hi = Math.max(Math.trunc(minInclusive), Math.trunc(maxInclusive));
  const { value, nextState } = nextFloat(state);
  const span = Math.max(1, hi - lo + 1);
  return {
    value: lo + Math.floor(value * span),
    nextState,
  };
}

export function nextChance(state: number, probability: number): PrngResult<boolean> {
  const clamped = Math.max(0, Math.min(1, probability));
  const { value, nextState } = nextFloat(state);
  return { value: value < clamped, nextState };
}

export function pickOne<T>(state: number, items: readonly T[]): PrngResult<T> {
  if (items.length === 0) {
    throw new Error('pickOne called with empty array');
  }
  const { value, nextState } = nextInt(state, 0, items.length - 1);
  return { value: items[value], nextState };
}
