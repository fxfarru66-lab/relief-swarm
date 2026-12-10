/** Seconds of the original timeline. The loader is replayed ~2.3× faster (≤ 1.2 s). */
export const T = {
  loaderOut: [2.35, 2.75],
  heroIn: 2.4,
  scriptWrite: [2.75, 3.6],
  swoosh: [2.7, 3.9],
  gadgetIn: [2.9, 3.5],
} as const;
export const LOADER_END = T.loaderOut[1];
/** The intro plays at the template's own pace; a click or key press skips it. */
export const LOADER_REAL_SECONDS = LOADER_END;

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const span = (t: number, ab: readonly number[]) => clamp01((t - ab[0]) / (ab[1] - ab[0]));
export const easeOut3 = (x: number) => 1 - Math.pow(1 - x, 3);
export const easeInOut3 = (x: number) =>
  x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;

/** Map real seconds since start to timeline seconds: the loader runs fast, the rest at normal speed. */
export function timeline(elapsed: number): number {
  const fast = LOADER_END / LOADER_REAL_SECONDS;
  return elapsed < LOADER_REAL_SECONDS
    ? elapsed * fast
    : LOADER_END + (elapsed - LOADER_REAL_SECONDS);
}

/** Point on the intro ink swoosh (0..1): x as a fraction of hero width, y in name heights. */
export function swooshAt(u: number): [number, number] {
  const P = [
    [0.3, 0.08],
    [0.55, 0.42],
    [0.86, 0.58],
    [0.76, 0.96],
    [0.46, 0.69],
    [0.2, 0.58],
    [0.03, 0.85],
  ];
  const s = clamp01(u) * (P.length - 1);
  const i = Math.min(P.length - 2, Math.floor(s));
  const f = s - i;
  const p0 = P[Math.max(0, i - 1)];
  const p1 = P[i];
  const p2 = P[i + 1];
  const p3 = P[Math.min(P.length - 1, i + 2)];
  const cr = (a: number, b: number, c: number, d: number) =>
    0.5 *
    (2 * b +
      (-a + c) * f +
      (2 * a - 5 * b + 4 * c - d) * f * f +
      (-a + 3 * b - 3 * c + d) * f * f * f);
  return [cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])];
}

/** Trail radius multiplier after `age` seconds: ink holds, then retracts. */
export function inkLife(age: number, hold: number): number {
  if (age < hold) return 1;
  const k = (age - hold) / 0.3;
  return k >= 1 ? 0 : 1 - k * k;
}
