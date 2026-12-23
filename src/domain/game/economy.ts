import type { EngineContext, GameState } from "./types";

/** True when the player can pay `cost` (always, with unlimited gold). */
export function canAfford(ctx: EngineContext, s: GameState, cost: number): boolean {
  return ctx.scenario.unlimitedGold === true || s.gold >= cost;
}

/** Takes `cost` gold unless gold is unlimited. */
export function payGold(ctx: EngineContext, s: GameState, cost: number): void {
  if (ctx.scenario.unlimitedGold !== true) s.gold -= cost;
}
