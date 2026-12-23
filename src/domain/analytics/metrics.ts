import { objectiveCompleted, requiredCopies } from "../game/engine";
import { ownedCopies } from "../game/inventory";
import type { EngineContext, GameState, Opportunity, TrainingEventType } from "../game/types";

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const a = [...xs].sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

export function mean(xs: number[]): number | null {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

export function ratio(n: number, d: number): number | null {
  return d > 0 ? n / d : null;
}

export interface ChampionBreakdown {
  championId: string;
  name: string;
  appearances: number;
  purchased: number;
  missed: number;
  expired: number;
  closedBlocked: number;
  conversion: number | null;
  medianTimeToPurchaseMs: number | null;
}

export interface SessionReport {
  outcome: {
    objectiveCompleted: boolean;
    completionReason: GameState["completionReason"];
    targetCopiesAcquired: number;
    targetCopiesRequired: number;
    targetCopiesRemaining: number;
    goldSpent: number;
    goldSpentRolls: number;
    goldSpentUnits: number;
    goldSpentXp: number;
    goldRemaining: number;
    totalRolls: number;
    rollsPerMinute: number | null;
    goldPerTargetCopy: number | null;
    sessionDurationMs: number;
  };
  opportunities: {
    total: number;
    purchased: number;
    missed: number;
    expired: number;
    closedBlocked: number;
    blocked: number;
    blockedDurationMs: number;
    delayed: number;
    wrongPurchases: number;
    purchaseRate: number | null;
    missRate: number | null;
    missRateDenominator: number;
    /** Grouped view: per champion per shop. */
    grouped: { total: number; purchased: number; missed: number };
  };
  timing: {
    shopResponse: { average: number | null; median: number | null; best: number | null; slowest: number | null; samples: number };
    timeToPurchase: { average: number | null; median: number | null; samples: number };
  };
  actionCounts: Partial<Record<TrainingEventType, number>>;
  champions: ChampionBreakdown[];
}

export function buildReport(ctx: EngineContext, s: GameState): SessionReport {
  const opps = s.opportunities;
  const by = (st: Opportunity["status"]) => opps.filter((o) => o.status === st);
  const purchased = by("PURCHASED");
  const missed = by("MISSED");
  const expired = by("EXPIRED");
  const closedBlocked = by("CLOSED_BLOCKED");
  const blocked = opps.filter((o) => o.everBlocked);

  const ttp = purchased.map((o) => (o.closedAtMs ?? o.openedAtMs) - o.openedAtMs);
  const latencies = s.shops
    .filter((r) => r.firstActionAtMs != null)
    .map((r) => (r.firstActionAtMs as number) - r.generatedAtMs);

  const actionCounts: Partial<Record<TrainingEventType, number>> = {};
  for (const e of s.events) actionCounts[e.type] = (actionCounts[e.type] ?? 0) + 1;

  // Grouped per champion per shop: an appearance group is purchased if any slot was bought,
  // missed if none bought and at least one slot was MISSED.
  const groups = new Map<string, Opportunity[]>();
  for (const o of opps) {
    const k = `${o.rollId}:${o.championId}`;
    groups.set(k, [...(groups.get(k) ?? []), o]);
  }
  let gPurchased = 0;
  let gMissed = 0;
  for (const g of groups.values()) {
    if (g.some((o) => o.status === "PURCHASED")) gPurchased++;
    else if (g.some((o) => o.status === "MISSED")) gMissed++;
  }

  const need = requiredCopies(ctx);
  const targets = ctx.scenario.targetChampionIds;
  const acquired = targets.reduce((a, id) => a + Math.min(ownedCopies(ctx, s, id), need), 0);
  const required = need * targets.length;
  const purchasedTargetCopies = s.events.filter(
    (e) => e.type === "CHAMPION_PURCHASED" && e.championId && targets.includes(e.championId),
  ).length;
  const goldSpent = s.goldSpentRolls + s.goldSpentUnits + s.goldSpentXp;
  const minutes = s.elapsedMs / 60000;

  const champions: ChampionBreakdown[] = targets.map((id) => {
    const mine = opps.filter((o) => o.championId === id);
    const p = mine.filter((o) => o.status === "PURCHASED");
    return {
      championId: id,
      name: ctx.champions.get(id)?.name ?? id,
      appearances: mine.length,
      purchased: p.length,
      missed: mine.filter((o) => o.status === "MISSED").length,
      expired: mine.filter((o) => o.status === "EXPIRED").length,
      closedBlocked: mine.filter((o) => o.status === "CLOSED_BLOCKED").length,
      conversion: ratio(p.length, mine.length),
      medianTimeToPurchaseMs: median(p.map((o) => (o.closedAtMs ?? 0) - o.openedAtMs)),
    };
  });

  return {
    outcome: {
      objectiveCompleted: objectiveCompleted(ctx, s),
      completionReason: s.completionReason,
      targetCopiesAcquired: acquired,
      targetCopiesRequired: required,
      targetCopiesRemaining: Math.max(0, required - acquired),
      goldSpent,
      goldSpentRolls: s.goldSpentRolls,
      goldSpentUnits: s.goldSpentUnits,
      goldSpentXp: s.goldSpentXp,
      goldRemaining: s.gold,
      totalRolls: s.rollCount,
      rollsPerMinute: minutes > 0 ? s.rollCount / minutes : null,
      goldPerTargetCopy: ratio(goldSpent, purchasedTargetCopies),
      sessionDurationMs: s.elapsedMs,
    },
    opportunities: {
      total: opps.length,
      purchased: purchased.length,
      missed: missed.length,
      expired: expired.length,
      closedBlocked: closedBlocked.length,
      blocked: blocked.length,
      blockedDurationMs: blocked.reduce((a, o) => a + o.blockedTotalMs, 0),
      delayed: opps.filter((o) => o.delayed).length,
      wrongPurchases: actionCounts.WRONG_PURCHASE ?? 0,
      purchaseRate: ratio(purchased.length, opps.length),
      missRate: ratio(missed.length, purchased.length + missed.length),
      missRateDenominator: purchased.length + missed.length,
      grouped: { total: groups.size, purchased: gPurchased, missed: gMissed },
    },
    timing: {
      shopResponse: {
        average: mean(latencies),
        median: median(latencies),
        best: latencies.length ? Math.min(...latencies) : null,
        slowest: latencies.length ? Math.max(...latencies) : null,
        samples: latencies.length,
      },
      timeToPurchase: { average: mean(ttp), median: median(ttp), samples: ttp.length },
    },
    actionCounts,
    champions,
  };
}
