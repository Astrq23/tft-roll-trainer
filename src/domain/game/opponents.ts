/**
 * Simulated opponents (7 bots) sharing the champion pool with the player.
 *
 * Every copy a bot holds — board, bench and its hidden 5-slot shop — is taken out of the shared
 * pool. Rolling bots refresh their shop over time: unbought champions go back to the pool and
 * five new ones are drawn, exactly like the player's shop.
 *
 * Bots act on the session clock but are advanced lazily, right before each player command is
 * applied (`advanceOpponents`). Nothing a bot does is observable between two player commands,
 * so this is equivalent to real-time simulation while keeping the engine deterministic and
 * replayable. Bots use their own RNG stream so they never shift the player's shop sequence.
 */
import { nextRandom } from "../../infrastructure/random/prng";
import { drawFromPool, pickWeighted, type Rng } from "./shop";
import type { EngineContext, GameState, Opponent, OpponentUnit, StarLevel } from "./types";

export const OPPONENT_COUNT = 7;
const BENCH_SIZE = 9;
const SHOP_SIZE = 5;

const NAMES = [
  "Mossy Lantern", "Quiet Thunder", "Paper Tiger", "Salt & Ember", "Lucky Seventh", "Velvet Hammer",
  "Owl at Noon", "Copper Fox", "Rollmaster", "Tidecaller", "Low Roll Larry", "Glass Cannon",
  "Midnight Snack", "Bench Warmer", "Gold Hoarder", "Pivot King", "Last Stand", "Slow Roller",
  "Hyper Roll", "Pocket Dragon",
];

/** Copies of a champion held by one unit of the given star level. */
const copies = (star: StarLevel) => (star === 3 ? 9 : star === 2 ? 3 : 1);

function botRand(s: GameState): number {
  const [v, next] = nextRandom(s.botRng);
  s.botRng = next;
  return v;
}

const randInt = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

function take(s: GameState, id: string, n: number): boolean {
  if ((s.pool[id] ?? 0) < n) return false;
  s.pool[id] -= n;
  return true;
}

function giveBack(s: GameState, id: string, n: number) {
  s.pool[id] = (s.pool[id] ?? 0) + n;
}

/** Picks one champion of a cost, preferring the bot's trait and champions it doesn't field yet. */
function pickChampion(ctx: EngineContext, s: GameState, r: Rng, cost: number, need: number, trait: string | null, avoid: Set<string>): string | null {
  const ids = Object.keys(s.pool)
    .filter((id) => ctx.champions.get(id)?.cost === cost && (s.pool[id] ?? 0) >= need)
    .sort();
  if (!ids.length) return null;
  return pickWeighted(r, ids, (id) => {
    const c = ctx.champions.get(id)!;
    let w = 1;
    if (trait && c.traits.includes(trait)) w *= 6;
    if (avoid.has(id)) w *= 0.05;
    return w;
  });
}

function setupOpponent(ctx: EngineContext, s: GameState, index: number, names: string[], traits: string[]): Opponent {
  const r: Rng = () => botRand(s);
  const { ruleset } = ctx;
  const delta = pickWeighted(r, [0, 1, 2], (d) => [4, 4, 2][d]) ?? 0;
  const level = Math.min(ruleset.maxLevel, Math.max(1, s.level + delta));
  const trait = traits.length ? traits[randInt(r, 0, traits.length - 1)] : null;
  // Boards lean towards higher costs than the shop odds of the same level.
  const odds = ruleset.shopOdds[Math.min(ruleset.maxLevel, level + 1)] ?? ruleset.shopOdds[ruleset.maxLevel];
  const twoStarChance: Record<number, number> = { 1: 0.8, 2: 0.7, 3: 0.5, 4: 0.25, 5: 0.08 };

  const board: OpponentUnit[] = [];
  const used = new Set<string>();
  for (let i = 0; i < level; i++) {
    const cost = pickWeighted(r, [1, 2, 3, 4, 5], (c) => odds[c - 1] ?? 0) ?? 1;
    let star: StarLevel = r() < (twoStarChance[cost] ?? 0) ? 2 : 1;
    if (star === 2 && cost === 1 && r() < 0.08) star = 3;
    let id = pickChampion(ctx, s, r, cost, copies(star), trait, used);
    if (!id && star > 1) {
      star = 1;
      id = pickChampion(ctx, s, r, cost, 1, trait, used);
    }
    if (!id) {
      // This cost tier is exhausted: any champion with a copy left.
      const any = Object.keys(s.pool).filter((k) => (s.pool[k] ?? 0) > 0).sort();
      id = any.length ? any[randInt(r, 0, any.length - 1)] : null;
      star = 1;
    }
    if (!id || !take(s, id, copies(star))) continue;
    board.push({ championId: id, star });
    used.add(id);
  }

  const bench: OpponentUnit[] = [];
  const benchCount = randInt(r, 0, 6);
  for (let i = 0; i < benchCount; i++) {
    const id = drawFromPool(ctx, s, level, r);
    if (id) bench.push({ championId: id, star: 1 });
  }

  const shop: (string | null)[] = [];
  for (let i = 0; i < SHOP_SIZE; i++) shop.push(drawFromPool(ctx, s, level, r));

  const op: Opponent = {
    id: `bot${index + 1}`,
    name: names[index],
    avatarId: board[0]?.championId ?? shop.find(Boolean) ?? "",
    hp: randInt(r, 12, 100),
    level,
    trait,
    board,
    bench,
    shop,
    gold: randInt(r, 8, 60),
    rolling: false,
    rolls: 0,
    nextActionMs: null,
  };
  mergeUnits(op);
  return op;
}

/** Creates the 7 opponents. Call once, before the player's first shop is drawn. */
export function initOpponents(ctx: EngineContext, s: GameState): void {
  const r: Rng = () => botRand(s);
  const names = [...NAMES];
  for (let i = names.length - 1; i > 0; i--) {
    const j = randInt(r, 0, i);
    [names[i], names[j]] = [names[j], names[i]];
  }
  // Traits shared by enough champions to build around.
  const counts = new Map<string, number>();
  for (const c of ctx.champions.values()) if (c.isEnabled) for (const t of c.traits) counts.set(t, (counts.get(t) ?? 0) + 1);
  const traits = [...counts].filter(([, n]) => n >= 4).map(([t]) => t).sort();

  s.opponents = [];
  for (let i = 0; i < OPPONENT_COUNT; i++) s.opponents.push(setupOpponent(ctx, s, i, names, traits));

  // A random number of them are rolling right now.
  const rolling = randInt(r, 1, 4);
  const order = s.opponents.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = randInt(r, 0, i);
    [order[i], order[j]] = [order[j], order[i]];
  }
  for (const i of order.slice(0, rolling)) {
    const op = s.opponents[i];
    op.rolling = true;
    op.gold = Math.max(op.gold, randInt(r, 20, 70));
    op.nextActionMs = s.elapsedMs + randInt(r, 400, 2500);
  }
  s.playerHp = randInt(r, 20, 100);
}

/** Runs every bot action scheduled up to `toMs`, in time order. */
export function advanceOpponents(ctx: EngineContext, s: GameState, toMs: number): void {
  for (let guard = 0; guard < 2000; guard++) {
    let next: Opponent | null = null;
    for (const op of s.opponents) {
      if (op.nextActionMs != null && op.nextActionMs <= toMs && (!next || op.nextActionMs < next.nextActionMs!)) next = op;
    }
    if (!next) return;
    botRoll(ctx, s, next);
  }
}

function botRoll(ctx: EngineContext, s: GameState, op: Opponent): void {
  const r: Rng = () => botRand(s);
  const at = op.nextActionMs!;
  if (op.gold < ctx.ruleset.rollCost) {
    op.rolling = false;
    op.nextActionMs = null;
    return;
  }
  op.gold -= ctx.ruleset.rollCost;
  op.rolls += 1;
  // Skipped champions go back to the shared pool, then a fresh shop is drawn.
  for (const id of op.shop) if (id) giveBack(s, id, 1);
  op.shop = [];
  for (let i = 0; i < SHOP_SIZE; i++) op.shop.push(drawFromPool(ctx, s, op.level, r));

  // Buy what fits the plan: copies of fielded units, or the bot's trait.
  const owned = new Set([...op.board, ...op.bench].map((u) => u.championId));
  for (let i = 0; i < op.shop.length; i++) {
    const id = op.shop[i];
    if (!id) continue;
    const def = ctx.champions.get(id);
    if (!def || op.gold < def.cost) continue;
    const wanted = owned.has(id) ? 0.85 : op.trait && def.traits.includes(op.trait) ? 0.45 : 0.06;
    if (r() >= wanted) continue;
    if (op.bench.length >= BENCH_SIZE) sellWorstBench(ctx, s, op);
    if (op.bench.length >= BENCH_SIZE) continue;
    op.gold -= def.cost;
    op.bench.push({ championId: id, star: 1 }); // already out of the pool (it was in the shop)
    op.shop[i] = null;
    owned.add(id);
    mergeUnits(op);
  }

  op.nextActionMs = op.gold >= ctx.ruleset.rollCost ? at + randInt(r, 900, 3200) : null;
  if (op.nextActionMs == null) op.rolling = false;
}

/** Sells the cheapest bench unit, returning its copies to the pool. */
function sellWorstBench(ctx: EngineContext, s: GameState, op: Opponent) {
  if (!op.bench.length) return;
  let worst = 0;
  const value = (u: OpponentUnit) => (ctx.champions.get(u.championId)?.cost ?? 1) * copies(u.star);
  op.bench.forEach((u, i) => {
    if (value(u) < value(op.bench[worst])) worst = i;
  });
  const [u] = op.bench.splice(worst, 1);
  giveBack(s, u.championId, copies(u.star));
  op.gold += value(u);
}

/** Combines 3 identical units into one of the next star (no copies change hands). */
function mergeUnits(op: Opponent) {
  for (let changed = true; changed; ) {
    changed = false;
    const all = [...op.board.map((u) => ({ u, z: "board" as const })), ...op.bench.map((u) => ({ u, z: "bench" as const }))];
    const groups = new Map<string, typeof all>();
    for (const e of all) {
      if (e.u.star >= 3) continue;
      const k = `${e.u.championId}|${e.u.star}`;
      groups.set(k, [...(groups.get(k) ?? []), e]);
    }
    for (const g of groups.values()) {
      if (g.length < 3) continue;
      const three = g.slice(0, 3);
      const onBoard = three.some((e) => e.z === "board");
      for (const e of three) {
        const list = e.z === "board" ? op.board : op.bench;
        list.splice(list.indexOf(e.u), 1);
      }
      const up: OpponentUnit = { championId: three[0].u.championId, star: (three[0].u.star + 1) as StarLevel };
      (onBoard ? op.board : op.bench).push(up);
      changed = true;
      break;
    }
  }
  // Keep the board full: field bench units if a merge freed a slot.
  while (op.board.length < op.level && op.bench.length) op.board.push(op.bench.shift()!);
}

/** Total copies of each champion held by bots (board + bench + hidden shops). */
export function opponentHoldings(s: GameState): Record<string, number> {
  const out: Record<string, number> = {};
  for (const op of s.opponents) {
    for (const u of [...op.board, ...op.bench]) out[u.championId] = (out[u.championId] ?? 0) + copies(u.star);
    for (const id of op.shop) if (id) out[id] = (out[id] ?? 0) + 1;
  }
  return out;
}
