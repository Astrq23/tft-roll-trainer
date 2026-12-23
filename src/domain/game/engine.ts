import { nextRandom, seedToState } from "../../infrastructure/random/prng";
import {
  activeOpportunities,
  closeOnPurchase,
  closeOnRefresh,
  expireAll,
  openForShop,
  reevaluate,
  type Emit,
} from "../opportunity/manager";
import {
  boardCapacity,
  boardCount,
  copiesForStar,
  firstEmptyBench,
  ownedCopies,
  positionOf,
  removeFromPosition,
  sellValue,
} from "./inventory";
import { buildShop, drawFromPool, initialPool, returnShopToPool, type Rng } from "./shop";
import { advanceOpponents, initOpponents } from "./opponents";
import { canAfford, payGold } from "./economy";
import type {
  EngineContext,
  EngineResult,
  FailureReason,
  GameState,
  TimedCommand,
  UnitInstance,
} from "./types";
import { mergeAll, purchaseWouldMerge } from "./upgrades";

export function createInitialState(ctx: EngineContext, sessionId: string): GameState {
  const { scenario, ruleset } = ctx;
  const s: GameState = {
    sessionId,
    status: "READY",
    completionReason: null,
    gold: scenario.startingGold,
    level: scenario.startingLevel,
    xp: 0,
    rollCount: 0,
    goldSpentRolls: 0,
    goldSpentUnits: 0,
    goldSpentXp: 0,
    goldFromSales: 0,
    shop: [],
    shopLocked: false,
    rollId: 0,
    units: {},
    bench: Array(ruleset.benchSize).fill(null),
    board: Array(ruleset.boardRows * ruleset.boardCols).fill(null),
    pool: {},
    rng: seedToState(scenario.seed),
    nextInstance: 1,
    elapsedMs: 0,
    shops: [],
    opportunities: [],
    events: [],
    seq: 0,
    opponents: [],
    // Separate stream for bots so they never shift the player's shop sequence.
    botRng: seedToState((scenario.seed ^ 0x5bd1e995) >>> 0),
    playerHp: 100,
  };
  s.pool = initialPool(ctx);
  placeStartingTargets(ctx, s);
  // Opponents exist before START so the player can scout them during the pre-roll phase.
  if (scenario.opponentsEnabled !== false) initOpponents(ctx, s);
  return s;
}

/** True when the scenario starts with 9 − n target copies so that buying n reaches 3★. */
export function usesPreplacedTargets(ctx: EngineContext): boolean {
  const { scenario } = ctx;
  return scenario.preplaceTargets !== false && (scenario.objective === "MULTIPLE" || scenario.objective === "THREE_STAR");
}

/** Copies of each target fielded at the start (9 − copies to buy), 0 when not used. */
export function startingTargetCopies(ctx: EngineContext): number {
  if (!usesPreplacedTargets(ctx)) return 0;
  return Math.max(0, ctx.ruleset.copiesPerUpgrade ** 2 - ctx.scenario.targetCopies);
}

/**
 * Fields the starting target copies, merged into stars (e.g. 6 → two 2★, 4 → one 2★ + one 1★).
 * Copies come out of the shared pool. Units go on the board while there is room, then the bench.
 */
function placeStartingTargets(ctx: EngineContext, s: GameState): void {
  const k = startingTargetCopies(ctx);
  if (k <= 0) return;
  const per = ctx.ruleset.copiesPerUpgrade;
  const cols = ctx.ruleset.boardCols;
  const rows = ctx.ruleset.boardRows;
  // Board slots: back rows first, centre outwards.
  const centreOut = Array.from({ length: cols }, (_, i) => i).sort((a, b) => Math.abs(a - (cols - 1) / 2) - Math.abs(b - (cols - 1) / 2) || a - b);
  const boardOrder = Array.from({ length: rows }, (_, i) => rows - 1 - i).flatMap((r) => centreOut.map((c) => r * cols + c));
  const capacity = boardCapacity(ctx, s.level);
  // Own stream so the player's shop sequence doesn't depend on this setup.
  let rng = seedToState((ctx.scenario.seed ^ 0x2c1b3c6d) >>> 0);
  const r01: Rng = () => {
    const [v, next] = nextRandom(rng);
    rng = next;
    return v;
  };

  const add = (id: string, star: 1 | 2, where: "board" | "bench"): boolean => {
    const slot = where === "board" && boardCount(s) < capacity ? boardOrder.find((i) => s.board[i] == null) : undefined;
    const bench = slot == null ? firstEmptyBench(s) : -1;
    if (slot == null && bench < 0) return false;
    const unit: UnitInstance = { instanceId: `u${s.nextInstance++}`, championId: id, starLevel: star };
    s.units[unit.instanceId] = unit;
    s.pool[id] -= copiesForStar(star, per);
    if (slot != null) s.board[slot] = unit.instanceId;
    else s.bench[bench] = unit.instanceId;
    return true;
  };

  // Targets: the highest-star unit of each goes on the board, the rest wait on the bench.
  const targets = ctx.scenario.targetChampionIds;
  for (const id of targets) {
    const copies = Math.min(k, s.pool[id] ?? 0);
    const stars: (1 | 2)[] = [...Array(Math.floor(copies / per)).fill(2), ...Array(copies % per).fill(1)];
    stars.forEach((star, i) => add(id, star, i === 0 ? "board" : "bench"));
  }

  // Fill the rest of the board with distinct random champions (no target, no duplicates).
  const used = new Set(targets);
  for (let tries = 0; boardCount(s) < capacity && tries < 200; tries++) {
    const id = drawFromPool(ctx, s, s.level, r01);
    if (id == null) break;
    s.pool[id] += 1; // drawFromPool takes the copy; add() takes it properly below
    if (used.has(id)) continue;
    used.add(id);
    add(id, 1, "board");
  }
}

export function requiredCopies(ctx: EngineContext): number {
  if (usesPreplacedTargets(ctx)) return ctx.ruleset.copiesPerUpgrade ** 2;
  switch (ctx.scenario.objective) {
    case "FIND":
      return 1;
    case "TWO_STAR":
      return ctx.ruleset.copiesPerUpgrade;
    case "THREE_STAR":
      return ctx.ruleset.copiesPerUpgrade ** 2;
    default:
      return ctx.scenario.targetCopies;
  }
}

export function objectiveCompleted(ctx: EngineContext, s: GameState): boolean {
  const need = requiredCopies(ctx);
  return ctx.scenario.targetChampionIds.every((id) => ownedCopies(ctx, s, id) >= need);
}

function fail(reason: FailureReason): { state: null; result: EngineResult } {
  return { state: null, result: { ok: false, reason } };
}

function makeEmit(s: GameState, tc: TimedCommand): Emit {
  return (type, extra = {}) => {
    s.events.push({
      id: `${s.sessionId}:${s.seq}`,
      sessionId: s.sessionId,
      sequence: s.seq++,
      type,
      timestamp: tc.at,
      elapsedMs: tc.elapsedMs,
      rollId: s.rollId || undefined,
      ...extra,
    });
  };
}

function generateShop(ctx: EngineContext, s: GameState, tc: TimedCommand, emit: Emit): void {
  returnShopToPool(s);
  s.rollId += 1;
  s.shop = buildShop(ctx, s);
  s.shops.push({
    rollId: s.rollId,
    generatedAtMs: tc.elapsedMs,
    firstActionAtMs: null,
    championIds: s.shop.map((x) => x.championId),
  });
  emit("SHOP_GENERATED", { metadata: { championIds: s.shop.map((x) => x.championId), level: s.level } });
  openForShop(ctx, s, tc, emit);
}

function markShopAction(s: GameState, tc: TimedCommand): void {
  const rec = s.shops[s.shops.length - 1];
  if (rec && rec.firstActionAtMs == null) rec.firstActionAtMs = tc.elapsedMs;
}

function completeSession(
  s: GameState,
  tc: TimedCommand,
  reason: NonNullable<GameState["completionReason"]>,
  emit: Emit,
): void {
  expireAll(s, tc, reason, emit);
  s.status = "COMPLETED";
  s.completionReason = reason;
  emit("SESSION_COMPLETED", { metadata: { reason }, goldAfter: s.gold });
}

function clampGold(ctx: EngineContext, gold: number): number {
  const cap = ctx.scenario.goldCap;
  return cap != null ? Math.min(cap, gold) : gold;
}

/**
 * Pure command handler. Returns a new state (input is never mutated) plus a result.
 * Failed commands are atomic: no state change, except BUY_CHAMPION failures which append
 * PURCHASE_ATTEMPTED / PURCHASE_FAILED events for analytics.
 */
export function applyCommand(
  ctx: EngineContext,
  prev: GameState,
  tc: TimedCommand,
): { state: GameState; result: EngineResult } {
  const out = handle(ctx, prev, tc);
  if (out.state) return { state: out.state, result: out.result };
  if (tc.cmd.type === "BUY_CHAMPION" && prev.status === "RUNNING") {
    const s = structuredClone(prev);
    s.elapsedMs = Math.max(s.elapsedMs, tc.elapsedMs);
    const emit = makeEmit(s, tc);
    const slot = s.shop[tc.cmd.slotIndex];
    markShopAction(s, tc);
    emit("CHAMPION_PURCHASE_ATTEMPTED", { slotIndex: tc.cmd.slotIndex, championId: slot?.championId ?? undefined });
    emit("PURCHASE_FAILED", {
      slotIndex: tc.cmd.slotIndex,
      championId: slot?.championId ?? undefined,
      goldBefore: s.gold,
      goldAfter: s.gold,
      metadata: { reason: out.result.ok ? undefined : out.result.reason },
    });
    return { state: s, result: out.result };
  }
  return { state: prev, result: out.result };
}

function handle(
  ctx: EngineContext,
  prev: GameState,
  tc: TimedCommand,
): { state: GameState | null; result: EngineResult } {
  const { cmd } = tc;
  const { ruleset, scenario } = ctx;
  const running = prev.status === "RUNNING";
  const ok = (state: GameState) => ({ state, result: { ok: true } as EngineResult });

  // Validate first (no clone needed for rejections).
  switch (cmd.type) {
    case "START":
      if (prev.status !== "READY") return fail("INVALID_COMMAND");
      break;
    case "PAUSE":
      if (!scenario.pauseEnabled) return fail("PAUSE_DISABLED");
      if (!running) return fail("SESSION_NOT_RUNNING");
      break;
    case "RESUME":
      if (prev.status !== "PAUSED") return fail("INVALID_COMMAND");
      break;
    case "END":
    case "TIME_UP":
    case "ABORT":
      if (prev.status !== "RUNNING" && prev.status !== "PAUSED") return fail("SESSION_NOT_RUNNING");
      break;
    default:
      if (!running) return fail("SESSION_NOT_RUNNING");
  }

  if (cmd.type === "ROLL_SHOP") {
    if (!canAfford(ctx, prev, ruleset.rollCost)) return fail("INSUFFICIENT_GOLD");
    if (scenario.maxRolls != null && prev.rollCount >= scenario.maxRolls) return fail("MAX_ROLLS_REACHED");
    if (scenario.goldBudget != null && prev.goldSpentRolls + ruleset.rollCost > scenario.goldBudget)
      return fail("GOLD_BUDGET_EXCEEDED");
  }
  if (cmd.type === "BUY_CHAMPION") {
    const slot = prev.shop[cmd.slotIndex];
    if (!slot) return fail("INVALID_SLOT");
    if (!slot.championId) return fail("SHOP_SLOT_EMPTY");
    if (slot.purchased) return fail("SHOP_SLOT_ALREADY_PURCHASED");
    const cost = ctx.champions.get(slot.championId)?.cost ?? 0;
    if (!canAfford(ctx, prev, cost)) return fail("INSUFFICIENT_GOLD");
    if (firstEmptyBench(prev) < 0 && !purchaseWouldMerge(ctx, prev, slot.championId)) return fail("BENCH_FULL");
  }
  if (cmd.type === "SELL_UNIT" && !prev.units[cmd.instanceId]) return fail("UNIT_NOT_FOUND");
  if (cmd.type === "MOVE_UNIT") {
    if (!prev.units[cmd.instanceId]) return fail("UNIT_NOT_FOUND");
    const len = cmd.to.zone === "BENCH" ? prev.bench.length : prev.board.length;
    if (!Number.isInteger(cmd.to.index) || cmd.to.index < 0 || cmd.to.index >= len) return fail("INVALID_DESTINATION");
    const from = positionOf(prev, cmd.instanceId);
    if (!from) return fail("UNIT_NOT_FOUND");
    const occupant = (cmd.to.zone === "BENCH" ? prev.bench : prev.board)[cmd.to.index];
    if (from.zone === "BENCH" && cmd.to.zone === "BOARD" && !occupant && boardCount(prev) >= boardCapacity(ctx, prev.level))
      return fail("BOARD_FULL");
  }
  if (cmd.type === "BUY_XP") {
    if (!scenario.buyXpEnabled) return fail("BUY_XP_DISABLED");
    if (prev.level >= ruleset.maxLevel) return fail("MAX_LEVEL");
    if (!canAfford(ctx, prev, ruleset.xpCost)) return fail("INSUFFICIENT_GOLD");
  }
  if ((cmd.type === "LOCK_SHOP" || cmd.type === "UNLOCK_SHOP") && !ruleset.lockEnabled) return fail("LOCK_DISABLED");

  // Commit on a clone.
  const s = structuredClone(prev);
  s.elapsedMs = Math.max(s.elapsedMs, tc.elapsedMs);
  const emit = makeEmit(s, tc);
  // Opponents act on the session clock; catch them up before the player's action touches the pool.
  if (running) advanceOpponents(ctx, s, s.elapsedMs);

  switch (cmd.type) {
    case "START": {
      s.status = "RUNNING";
      emit("SESSION_STARTED", { goldAfter: s.gold, metadata: { seed: scenario.seed, rulesetVersion: ruleset.version } });
      // Bot roll timers were scheduled from t=0, which is exactly when the roll clock starts.
      generateShop(ctx, s, tc, emit);
      reevaluate(ctx, s, tc, emit);
      return ok(s);
    }
    case "PAUSE":
      s.status = "PAUSED";
      emit("SESSION_PAUSED");
      return ok(s);
    case "RESUME":
      s.status = "RUNNING";
      emit("SESSION_RESUMED");
      return ok(s);
    case "END":
      completeSession(s, tc, "PLAYER_ENDED", emit);
      return ok(s);
    case "TIME_UP":
      completeSession(s, tc, "TIME_UP", emit);
      return ok(s);
    case "ABORT":
      expireAll(s, tc, "ABORTED", emit);
      s.status = "ABORTED";
      emit("SESSION_ABORTED");
      return ok(s);
    case "ROLL_SHOP": {
      markShopAction(s, tc);
      const goldBefore = s.gold;
      payGold(ctx, s, ruleset.rollCost);
      s.goldSpentRolls += ruleset.rollCost;
      s.rollCount += 1;
      closeOnRefresh(s, tc, goldBefore, s.gold, emit);
      emit("SHOP_REFRESHED", { goldBefore, goldAfter: s.gold, metadata: { rollCount: s.rollCount } });
      generateShop(ctx, s, tc, emit);
      reevaluate(ctx, s, tc, emit);
      return ok(s);
    }
    case "BUY_CHAMPION": {
      markShopAction(s, tc);
      const slot = s.shop[cmd.slotIndex];
      const championId = slot.championId as string;
      const cost = ctx.champions.get(championId)?.cost ?? 0;
      const goldBefore = s.gold;
      emit("CHAMPION_PURCHASE_ATTEMPTED", { slotIndex: cmd.slotIndex, championId });

      const isTarget = scenario.targetChampionIds.includes(championId);
      const openTargets = activeOpportunities(s).filter((o) => o.status === "OPEN");
      if (!isTarget && openTargets.length > 0) {
        emit("WRONG_PURCHASE", {
          slotIndex: cmd.slotIndex,
          championId,
          metadata: { openTargetSlots: openTargets.map((o) => o.slotIndex) },
        });
      }

      payGold(ctx, s, cost);
      s.goldSpentUnits += cost;
      slot.purchased = true;
      const unit: UnitInstance = { instanceId: `u${s.nextInstance++}`, championId, starLevel: 1 };
      const free = firstEmptyBench(s);
      let pending: UnitInstance | null = null;
      if (free >= 0) {
        s.units[unit.instanceId] = unit;
        s.bench[free] = unit.instanceId;
      } else {
        pending = unit;
      }
      emit("CHAMPION_PURCHASED", {
        slotIndex: cmd.slotIndex,
        championId,
        goldBefore,
        goldAfter: s.gold,
        metadata: { instanceId: unit.instanceId, cost, isTarget },
      });
      for (const step of mergeAll(ctx, s, championId, pending)) {
        emit("CHAMPION_UPGRADED", { championId, metadata: { ...step } });
      }
      closeOnPurchase(ctx, s, cmd.slotIndex, tc, emit);
      reevaluate(ctx, s, tc, emit);
      if (scenario.endOnObjective && objectiveCompleted(ctx, s)) completeSession(s, tc, "OBJECTIVE", emit);
      return ok(s);
    }
    case "SELL_UNIT": {
      markShopAction(s, tc);
      const u = s.units[cmd.instanceId];
      const value = sellValue(ctx, u.championId, u.starLevel);
      const goldBefore = s.gold;
      removeFromPosition(s, u.instanceId);
      delete s.units[u.instanceId];
      s.pool[u.championId] = (s.pool[u.championId] ?? 0) + copiesForStar(u.starLevel, ruleset.copiesPerUpgrade);
      s.gold = clampGold(ctx, s.gold + value);
      s.goldFromSales += s.gold - goldBefore;
      emit("CHAMPION_SOLD", {
        championId: u.championId,
        goldBefore,
        goldAfter: s.gold,
        metadata: { instanceId: u.instanceId, starLevel: u.starLevel, value },
      });
      reevaluate(ctx, s, tc, emit);
      return ok(s);
    }
    case "MOVE_UNIT": {
      const from = positionOf(s, cmd.instanceId)!;
      if (from.zone === cmd.to.zone && from.index === cmd.to.index) return ok(prev);
      const fromArr = from.zone === "BENCH" ? s.bench : s.board;
      const toArr = cmd.to.zone === "BENCH" ? s.bench : s.board;
      const occupant = toArr[cmd.to.index];
      toArr[cmd.to.index] = cmd.instanceId;
      fromArr[from.index] = occupant;
      emit("UNIT_MOVED", {
        championId: s.units[cmd.instanceId].championId,
        metadata: { instanceId: cmd.instanceId, from, to: cmd.to, swappedWith: occupant },
      });
      reevaluate(ctx, s, tc, emit);
      return ok(s);
    }
    case "BUY_XP": {
      markShopAction(s, tc);
      const goldBefore = s.gold;
      payGold(ctx, s, ruleset.xpCost);
      s.goldSpentXp += ruleset.xpCost;
      s.xp += ruleset.xpPerPurchase;
      const levelBefore = s.level;
      while (s.level < ruleset.maxLevel && s.xp >= (ruleset.xpToNext[s.level] ?? Infinity)) {
        s.xp -= ruleset.xpToNext[s.level];
        s.level += 1;
      }
      if (s.level >= ruleset.maxLevel) s.xp = 0;
      emit("XP_PURCHASED", { goldBefore, goldAfter: s.gold, metadata: { xp: s.xp, level: s.level } });
      if (s.level !== levelBefore) {
        emit("LEVEL_CHANGED", {
          metadata: { from: levelBefore, to: s.level, boardCapacity: boardCapacity(ctx, s.level) },
        });
      }
      reevaluate(ctx, s, tc, emit);
      return ok(s);
    }
    case "LOCK_SHOP":
      if (s.shopLocked) return ok(prev);
      markShopAction(s, tc);
      s.shopLocked = true;
      emit("SHOP_LOCKED");
      return ok(s);
    case "UNLOCK_SHOP":
      if (!s.shopLocked) return ok(prev);
      markShopAction(s, tc);
      s.shopLocked = false;
      emit("SHOP_UNLOCKED");
      return ok(s);
  }
}

/** Deterministic replay: re-apply a recorded command sequence from a fresh state. */
export function replay(ctx: EngineContext, sessionId: string, commands: TimedCommand[]): GameState {
  let s = createInitialState(ctx, sessionId);
  for (const tc of commands) s = applyCommand(ctx, s, tc).state;
  return s;
}

/** Stable fingerprint of the committed gameplay state (for replay verification). */
export function stateFingerprint(s: GameState): string {
  const core = {
    status: s.status,
    gold: s.gold,
    level: s.level,
    xp: s.xp,
    rollCount: s.rollCount,
    shop: s.shop,
    units: Object.keys(s.units)
      .sort()
      .map((k) => s.units[k]),
    bench: s.bench,
    board: s.board,
    rng: s.rng,
    opps: s.opportunities.map((o) => `${o.id}:${o.status}`),
    events: s.events.length,
  };
  const str = JSON.stringify(core);
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
