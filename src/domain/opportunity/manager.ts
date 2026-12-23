import { firstEmptyBench } from "../game/inventory";
import { canAfford } from "../game/economy";
import { purchaseWouldMerge } from "../game/upgrades";
import type {
  BlockReason,
  EngineContext,
  GameState,
  Opportunity,
  TimedCommand,
  TrainingEvent,
  TrainingEventType,
} from "../game/types";

// Opportunity lifecycle (per slot granularity):
//   OPEN ──buy──> PURCHASED
//   OPEN ──refresh──> MISSED
//   OPEN/BLOCKED ──session end──> EXPIRED
//   OPEN <──> BLOCKED (constraint appears / resolves while shop is live)
//   BLOCKED ──refresh──> CLOSED_BLOCKED (not a miss: the player couldn't buy)

export type Emit = (type: TrainingEventType, extra?: Partial<TrainingEvent>) => void;

const TERMINAL = new Set(["PURCHASED", "MISSED", "EXPIRED", "CLOSED_BLOCKED"]);

export function isTerminal(o: Opportunity): boolean {
  return TERMINAL.has(o.status);
}

export function activeOpportunities(s: GameState): Opportunity[] {
  return s.opportunities.filter((o) => !isTerminal(o) && o.rollId === s.rollId);
}

/** Why the player can't buy this champion right now (gold/space only). */
export function blockReasonFor(ctx: EngineContext, s: GameState, championId: string): BlockReason | null {
  const cost = ctx.champions.get(championId)?.cost ?? 0;
  if (!canAfford(ctx, s, cost)) return "INSUFFICIENT_GOLD";
  if (firstEmptyBench(s) < 0 && !purchaseWouldMerge(ctx, s, championId)) return "BENCH_FULL";
  return null;
}

export function openForShop(ctx: EngineContext, s: GameState, tc: TimedCommand, emit: Emit): void {
  const targets = new Set(ctx.scenario.targetChampionIds);
  for (const slot of s.shop) {
    if (!slot.championId || !targets.has(slot.championId)) continue;
    const o: Opportunity = {
      id: `${s.sessionId}:${s.rollId}:${slot.slotIndex}`,
      rollId: s.rollId,
      slotIndex: slot.slotIndex,
      championId: slot.championId,
      status: "OPEN",
      openedAtMs: tc.elapsedMs,
      closedAtMs: null,
      goldAtOpen: s.gold,
      goldBeforeClose: null,
      goldAfterClose: null,
      blockedReason: null,
      blockedSinceMs: null,
      blockedTotalMs: 0,
      blockedReasons: [],
      everBlocked: false,
      delayed: false,
      purchasableAtClose: null,
    };
    s.opportunities.push(o);
    emit("OPPORTUNITY_OPENED", { opportunityId: o.id, championId: o.championId, slotIndex: o.slotIndex });
  }
}

/** Re-evaluate OPEN/BLOCKED transitions after any committed state change. */
export function reevaluate(ctx: EngineContext, s: GameState, tc: TimedCommand, emit: Emit): void {
  for (const o of activeOpportunities(s)) {
    const reason = blockReasonFor(ctx, s, o.championId);
    if (o.status === "OPEN" && reason) {
      o.status = "BLOCKED";
      o.blockedReason = reason;
      o.blockedSinceMs = tc.elapsedMs;
      o.everBlocked = true;
      if (!o.blockedReasons.includes(reason)) o.blockedReasons.push(reason);
      emit("OPPORTUNITY_BLOCKED", { opportunityId: o.id, championId: o.championId, slotIndex: o.slotIndex, metadata: { reason } });
    } else if (o.status === "BLOCKED" && !reason) {
      o.blockedTotalMs += tc.elapsedMs - (o.blockedSinceMs ?? tc.elapsedMs);
      o.status = "OPEN";
      o.blockedReason = null;
      o.blockedSinceMs = null;
      emit("OPPORTUNITY_REOPENED", { opportunityId: o.id, championId: o.championId, slotIndex: o.slotIndex });
    } else if (o.status === "BLOCKED" && reason && reason !== o.blockedReason) {
      o.blockedReason = reason;
      if (!o.blockedReasons.includes(reason)) o.blockedReasons.push(reason);
    }
  }
}

function close(o: Opportunity, status: Opportunity["status"], tc: TimedCommand): void {
  if (o.status === "BLOCKED" && o.blockedSinceMs != null) {
    o.blockedTotalMs += tc.elapsedMs - o.blockedSinceMs;
    o.blockedSinceMs = null;
  }
  o.status = status;
  o.closedAtMs = tc.elapsedMs;
}

export function closeOnRefresh(
  s: GameState,
  tc: TimedCommand,
  goldBefore: number,
  goldAfter: number,
  emit: Emit,
): void {
  for (const o of activeOpportunities(s)) {
    o.goldBeforeClose = goldBefore;
    o.goldAfterClose = goldAfter;
    if (o.status === "OPEN") {
      o.purchasableAtClose = true;
      close(o, "MISSED", tc);
      emit("OPPORTUNITY_MISSED", {
        opportunityId: o.id,
        championId: o.championId,
        slotIndex: o.slotIndex,
        goldBefore,
        goldAfter,
        metadata: { classification: "MISSED_REFRESH", openedAtMs: o.openedAtMs },
      });
    } else {
      o.purchasableAtClose = false;
      const reason = o.blockedReason;
      close(o, "CLOSED_BLOCKED", tc);
      emit("OPPORTUNITY_CLOSED_BLOCKED", {
        opportunityId: o.id,
        championId: o.championId,
        slotIndex: o.slotIndex,
        goldBefore,
        goldAfter,
        metadata: { reason },
      });
    }
  }
}

export function closeOnPurchase(
  ctx: EngineContext,
  s: GameState,
  slotIndex: number,
  tc: TimedCommand,
  emit: Emit,
): void {
  const o = activeOpportunities(s).find((x) => x.slotIndex === slotIndex);
  if (!o) return;
  close(o, "PURCHASED", tc);
  o.purchasableAtClose = true;
  const timeToPurchase = tc.elapsedMs - o.openedAtMs;
  emit("OPPORTUNITY_PURCHASED", {
    opportunityId: o.id,
    championId: o.championId,
    slotIndex,
    metadata: { timeToPurchaseMs: timeToPurchase },
  });
  if (timeToPurchase > ctx.ruleset.delayedPurchaseThresholdMs) {
    o.delayed = true;
    emit("DELAYED_PURCHASE", {
      opportunityId: o.id,
      championId: o.championId,
      slotIndex,
      metadata: { timeToPurchaseMs: timeToPurchase, thresholdMs: ctx.ruleset.delayedPurchaseThresholdMs },
    });
  }
}

export function expireAll(s: GameState, tc: TimedCommand, reason: string, emit: Emit): void {
  for (const o of s.opportunities) {
    if (isTerminal(o)) continue;
    o.purchasableAtClose = o.status === "OPEN";
    close(o, "EXPIRED", tc);
    emit("OPPORTUNITY_EXPIRED", {
      opportunityId: o.id,
      championId: o.championId,
      slotIndex: o.slotIndex,
      metadata: { classification: "EXPIRED_TIMER", reason },
    });
  }
}
