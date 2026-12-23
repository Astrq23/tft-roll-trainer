import { nextRandom } from "../../infrastructure/random/prng";
import type { EngineContext, GameState, ShopSlot } from "./types";

/** Draw a random number from the state's PRNG and advance it. */
export function rand(s: GameState): number {
  const [v, next] = nextRandom(s.rng);
  s.rng = next;
  return v;
}

export function initialPool(ctx: EngineContext): Record<string, number> {
  const pool: Record<string, number> = {};
  for (const c of ctx.champions.values()) {
    if (!c.isEnabled) continue;
    pool[c.id] = ctx.ruleset.poolSizeByCost[c.cost] ?? 0;
  }
  return pool;
}

function remainingByCost(ctx: EngineContext, s: GameState): Record<number, number> {
  const out: Record<number, number> = {};
  for (const [id, n] of Object.entries(s.pool)) {
    const cost = ctx.champions.get(id)?.cost;
    if (cost == null) continue;
    out[cost] = (out[cost] ?? 0) + n;
  }
  return out;
}

export type Rng = () => number;

export function pickWeighted<T>(r01: Rng, items: T[], weight: (t: T) => number): T | null {
  const total = items.reduce((a, t) => a + weight(t), 0);
  if (total <= 0) return null;
  let r = r01() * total;
  for (const t of items) {
    r -= weight(t);
    if (r < 0) return t;
  }
  return items[items.length - 1];
}

/** Draw one champion id from the pool by level odds, removing it from the pool. */
export function drawChampion(ctx: EngineContext, s: GameState): string | null {
  return drawFromPool(ctx, s, s.level, () => rand(s));
}

/** Shared-pool draw for any player (you or an opponent) at a given level, with its own RNG. */
export function drawFromPool(ctx: EngineContext, s: GameState, level: number, r01: Rng): string | null {
  const odds = ctx.ruleset.shopOdds[level] ?? ctx.ruleset.shopOdds[ctx.ruleset.maxLevel];
  const remaining = remainingByCost(ctx, s);
  const costs = [1, 2, 3, 4, 5];
  let cost = pickWeighted(r01, costs, (c) => ((remaining[c] ?? 0) > 0 ? odds[c - 1] ?? 0 : 0));
  if (cost == null) {
    // Odds tiers exhausted: fall back to any tier that still has copies.
    cost = pickWeighted(r01, costs, (c) => remaining[c] ?? 0);
    if (cost == null) return null;
  }
  // Sorted ids keep generation stable regardless of object insertion order.
  const ids = Object.keys(s.pool)
    .filter((id) => ctx.champions.get(id)?.cost === cost && s.pool[id] > 0)
    .sort();
  const id = pickWeighted(r01, ids, (i) => s.pool[i]);
  if (id == null) return null;
  s.pool[id] -= 1;
  return id;
}

/** Returns unpurchased shop champions to the pool. */
export function returnShopToPool(s: GameState): void {
  for (const slot of s.shop) {
    if (slot.championId && !slot.purchased) s.pool[slot.championId] = (s.pool[slot.championId] ?? 0) + 1;
  }
}

export function buildShop(ctx: EngineContext, s: GameState): ShopSlot[] {
  const slots: ShopSlot[] = [];
  for (let i = 0; i < ctx.ruleset.shopSlots; i++) {
    slots.push({ slotIndex: i, championId: drawChampion(ctx, s), purchased: false });
  }
  return slots;
}
