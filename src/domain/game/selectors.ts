// Derived UI state (Section 18.11). Components render these; they never compute rules.
import { requiredCopies } from "./engine";
import { canAfford } from "./economy";
import { boardCapacity, boardCount, firstEmptyBench, ownedCopies, sellValue, unitsOfChampion } from "./inventory";
import type { EngineContext, GameState, StarLevel } from "./types";
import { mergeAll } from "./upgrades";

export type ShopBlockedReason = "INSUFFICIENT_GOLD" | "BENCH_FULL" | "SHOP_SLOT_ALREADY_PURCHASED" | "SESSION_NOT_RUNNING";

export interface ShopUpgradePreview {
  championId: string;
  ownedCopies: number;
  copiesAfterPurchase: number;
  currentStarLevel?: StarLevel;
  resultingStarLevel?: StarLevel;
  willUpgrade: boolean;
  upgradeTarget?: 2 | 3;
  progressLabel?: string;
  canPurchase: boolean;
  blockedReason?: ShopBlockedReason;
  message?: string;
}

export interface ShopCardViewModel {
  slotIndex: number;
  championId: string | null;
  name: string;
  cost: number;
  traits: string[];
  portraitUrl?: string;
  splashUrl?: string;
  isTarget: boolean;
  isPurchased: boolean;
  canPurchase: boolean;
  blockedReason?: ShopBlockedReason;
  goldShort: number;
  upgradePreview?: ShopUpgradePreview;
}

export function getUpgradePreview(ctx: EngineContext, s: GameState, championId: string, slotPurchased = false): ShopUpgradePreview {
  const n = ctx.ruleset.copiesPerUpgrade;
  const owned = ownedCopies(ctx, s, championId);
  const after = owned + 1;
  const units = unitsOfChampion(s, championId);
  const currentStar = units.length ? (Math.max(...units.map((u) => u.starLevel)) as StarLevel) : undefined;

  // Simulate the merge on a scratch copy so the preview follows the real engine rule.
  const scratch = structuredClone(s);
  const pending = { instanceId: "__preview__", championId, starLevel: 1 as StarLevel };
  const free = firstEmptyBench(scratch);
  let extra = null;
  if (free >= 0) {
    scratch.units[pending.instanceId] = pending;
    scratch.bench[free] = pending.instanceId;
  } else extra = pending;
  const steps = mergeAll(ctx, scratch, championId, extra);
  const willUpgrade = steps.length > 0;
  const resultingStar = willUpgrade ? steps[steps.length - 1].toStar : 1;

  const cost = ctx.champions.get(championId)?.cost ?? 0;
  let blockedReason: ShopBlockedReason | undefined;
  if (s.status !== "RUNNING") blockedReason = "SESSION_NOT_RUNNING";
  else if (slotPurchased) blockedReason = "SHOP_SLOT_ALREADY_PURCHASED";
  else if (!canAfford(ctx, s, cost)) blockedReason = "INSUFFICIENT_GOLD";
  else if (free < 0 && !willUpgrade) blockedReason = "BENCH_FULL";

  let progressLabel: string | undefined;
  if (!willUpgrade && owned > 0) {
    if (after < n) progressLabel = `${after}/${n}`;
    else if (after < n * n) progressLabel = `${after}/${n * n}`;
  }

  const name = ctx.champions.get(championId)?.name ?? championId;
  let message: string | undefined;
  if (willUpgrade) message = `Buying this upgrades ${name} to ${resultingStar}★`;
  else if (progressLabel) message = `You own ${owned} copies (1★ equivalent). After buying: ${progressLabel}`;

  return {
    championId,
    ownedCopies: owned,
    copiesAfterPurchase: after,
    currentStarLevel: currentStar,
    resultingStarLevel: resultingStar,
    willUpgrade,
    upgradeTarget: willUpgrade ? (resultingStar as 2 | 3) : undefined,
    progressLabel,
    canPurchase: !blockedReason,
    blockedReason,
    message,
  };
}

export function getShopCards(ctx: EngineContext, s: GameState): ShopCardViewModel[] {
  const targets = new Set(ctx.scenario.targetChampionIds);
  return s.shop.map((slot) => {
    const def = slot.championId ? ctx.champions.get(slot.championId) : undefined;
    if (!slot.championId || !def) {
      return {
        slotIndex: slot.slotIndex,
        championId: null,
        name: "",
        cost: 0,
        traits: [],
        isTarget: false,
        isPurchased: slot.purchased,
        canPurchase: false,
        goldShort: 0,
      };
    }
    const preview = getUpgradePreview(ctx, s, slot.championId, slot.purchased);
    return {
      slotIndex: slot.slotIndex,
      championId: slot.championId,
      name: def.name,
      cost: def.cost,
      traits: def.traits,
      portraitUrl: def.portraitUrl,
      splashUrl: def.splashUrl,
      isTarget: targets.has(slot.championId),
      isPurchased: slot.purchased,
      canPurchase: preview.canPurchase,
      blockedReason: preview.blockedReason,
      goldShort: ctx.scenario.unlimitedGold ? 0 : Math.max(0, def.cost - s.gold),
      upgradePreview: preview,
    };
  });
}

export interface TargetProgress {
  championId: string;
  name: string;
  ownedCopies: number;
  requiredCopies: number;
  completed: boolean;
}

export function getTargetProgress(ctx: EngineContext, s: GameState): TargetProgress[] {
  const need = requiredCopies(ctx);
  return ctx.scenario.targetChampionIds.map((id) => {
    const owned = ownedCopies(ctx, s, id);
    return {
      championId: id,
      name: ctx.champions.get(id)?.name ?? id,
      ownedCopies: owned,
      requiredCopies: need,
      completed: owned >= need,
    };
  });
}

export interface UnitViewModel {
  instanceId: string;
  championId: string;
  name: string;
  cost: number;
  traits: string[];
  portraitUrl?: string;
  starLevel: StarLevel;
  sellValue: number;
  isTarget: boolean;
  ownedCopies: number;
}

export function getUnitView(ctx: EngineContext, s: GameState, instanceId: string | null): UnitViewModel | null {
  if (!instanceId) return null;
  const u = s.units[instanceId];
  if (!u) return null;
  const def = ctx.champions.get(u.championId);
  return {
    instanceId,
    championId: u.championId,
    name: def?.name ?? u.championId,
    cost: def?.cost ?? 1,
    traits: def?.traits ?? [],
    portraitUrl: def?.portraitUrl,
    starLevel: u.starLevel,
    sellValue: sellValue(ctx, u.championId, u.starLevel),
    isTarget: ctx.scenario.targetChampionIds.includes(u.championId),
    ownedCopies: ownedCopies(ctx, s, u.championId),
  };
}

export function getEconomy(ctx: EngineContext, s: GameState) {
  const { ruleset, scenario } = ctx;
  const xpToNext = s.level >= ruleset.maxLevel ? 0 : ruleset.xpToNext[s.level] ?? 0;
  let rollBlocked: string | undefined;
  if (s.status !== "RUNNING") rollBlocked = "SESSION_NOT_RUNNING";
  else if (!canAfford(ctx, s, ruleset.rollCost)) rollBlocked = "INSUFFICIENT_GOLD";
  else if (scenario.maxRolls != null && s.rollCount >= scenario.maxRolls) rollBlocked = "MAX_ROLLS_REACHED";
  else if (scenario.goldBudget != null && s.goldSpentRolls + ruleset.rollCost > scenario.goldBudget) rollBlocked = "GOLD_BUDGET_EXCEEDED";
  let xpBlocked: string | undefined;
  if (!scenario.buyXpEnabled) xpBlocked = "BUY_XP_DISABLED";
  else if (s.status !== "RUNNING") xpBlocked = "SESSION_NOT_RUNNING";
  else if (s.level >= ruleset.maxLevel) xpBlocked = "MAX_LEVEL";
  else if (!canAfford(ctx, s, ruleset.xpCost)) xpBlocked = "INSUFFICIENT_GOLD";
  return {
    gold: s.gold,
    unlimitedGold: scenario.unlimitedGold === true,
    goldCap: scenario.goldCap,
    atCap: scenario.goldCap != null && s.gold >= scenario.goldCap,
    level: s.level,
    xp: s.xp,
    xpToNext,
    rollCost: ruleset.rollCost,
    xpCost: ruleset.xpCost,
    rollCount: s.rollCount,
    maxRolls: scenario.maxRolls,
    goldSpent: s.goldSpentRolls + s.goldSpentUnits + s.goldSpentXp,
    rollBlocked,
    xpBlocked,
    boardCount: boardCount(s),
    boardCapacity: boardCapacity(ctx, s.level),
    odds: ruleset.shopOdds[s.level] ?? [],
    shopLocked: s.shopLocked,
  };
}

/** Remaining pool copies per cost tier (for odds panel). */
export function getPoolByCost(ctx: EngineContext, s: GameState): Record<number, { remaining: number; total: number }> {
  const out: Record<number, { remaining: number; total: number }> = {};
  for (const c of ctx.champions.values()) {
    if (!c.isEnabled) continue;
    const total = ctx.ruleset.poolSizeByCost[c.cost] ?? 0;
    const inShop = s.shop.filter((x) => x.championId === c.id && !x.purchased).length;
    const e = (out[c.cost] ??= { remaining: 0, total: 0 });
    e.total += total;
    e.remaining += (s.pool[c.id] ?? 0) + inShop;
  }
  return out;
}
