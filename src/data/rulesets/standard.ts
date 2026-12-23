import type { Ruleset } from "../../domain/game/types";

// Training ruleset. Numbers are a reasonable approximation for practice,
// not an authoritative copy of any live game patch.
export const STANDARD_RULESET: Ruleset = {
  id: "standard",
  version: "1.1.0",
  name: "Standard Training Ruleset",
  isApproximation: true,
  shopSlots: 5,
  rollCost: 2,
  xpCost: 4,
  xpPerPurchase: 4,
  minLevel: 1,
  maxLevel: 10,
  xpToNext: { 1: 2, 2: 2, 3: 6, 4: 10, 5: 20, 6: 36, 7: 48, 8: 76, 9: 84 },
  shopOdds: {
    1: [100, 0, 0, 0, 0],
    2: [100, 0, 0, 0, 0],
    3: [75, 25, 0, 0, 0],
    4: [55, 30, 15, 0, 0],
    5: [45, 33, 20, 2, 0],
    6: [30, 40, 25, 5, 0],
    7: [19, 30, 40, 10, 1],
    8: [17, 24, 32, 24, 3],
    9: [15, 18, 25, 30, 12],
    10: [5, 10, 20, 40, 25],
  },
  poolSizeByCost: { 1: 30, 2: 25, 3: 18, 4: 10, 5: 9 },
  benchSize: 9,
  boardRows: 4,
  boardCols: 7,
  boardCapacityByLevel: { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, 10: 10 },
  copiesPerUpgrade: 3,
  maxStar: 3,
  sellPenaltyAboveOneStar: 1,
  lockEnabled: true,
  delayedPurchaseThresholdMs: 3000,
};

export const RULESETS: Record<string, Ruleset> = { [STANDARD_RULESET.id]: STANDARD_RULESET };
