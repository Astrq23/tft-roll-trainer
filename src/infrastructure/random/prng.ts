// Seeded PRNG (mulberry32). State is a single uint32 so it can live inside GameState
// and be cloned/serialized, which keeps the engine deterministic and replayable.

export function nextRandom(state: number): [value: number, nextState: number] {
  let t = (state + 0x6d2b79f5) >>> 0;
  const nextState = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [value, nextState];
}

export function seedToState(seed: number): number {
  return (Math.floor(Math.abs(seed)) ^ 0x9e3779b9) >>> 0;
}

/** Only for picking a fresh seed outside the engine. Never used inside domain logic. */
export function generateSeed(): number {
  return Math.floor(Math.random() * 2_147_483_647);
}
