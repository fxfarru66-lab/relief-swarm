// Numerical Recipes LCG, with unsigned 32-bit state and output in [0, 1).
/** Seeded pseudo-random generator, so every run of the scenario is reproducible. */
export function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}
