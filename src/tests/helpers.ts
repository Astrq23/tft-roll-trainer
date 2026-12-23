import { DEFAULT_PACK } from "../data/champions/defaultPack";
import { STANDARD_RULESET } from "../data/rulesets/standard";
import { applyCommand, createInitialState } from "../domain/game/engine";
import type { EngineContext, GameCommand, GameState, ScenarioConfig, TimedCommand } from "../domain/game/types";

export function makeCtx(over: Partial<ScenarioConfig> = {}): EngineContext {
  const scenario: ScenarioConfig = {
    durationMs: 60000,
    startingGold: 50,
    startingLevel: 7,
    targetChampionIds: ["morwen"],
    targetCopies: 3,
    objective: "MULTIPLE",
    difficulty: "NORMAL",
    buyXpEnabled: true,
    pauseEnabled: true,
    endOnObjective: false,
    rulesetId: "standard",
    packId: "default",
    seed: 12345,
    // Mechanics tests start from an empty board; pre-placed targets have their own tests.
    preplaceTargets: false,
    ...over,
  };
  return {
    ruleset: STANDARD_RULESET,
    scenario,
    champions: new Map(DEFAULT_PACK.champions.map((c) => [c.id, c])),
  };
}

export class Harness {
  state: GameState;
  t = 0;
  commands: TimedCommand[] = [];
  constructor(public ctx: EngineContext) {
    this.state = createInitialState(ctx, "test");
  }
  run(cmd: GameCommand, advanceMs = 100) {
    this.t += advanceMs;
    const tc = { cmd, elapsedMs: this.t, at: 1_700_000_000_000 + this.t };
    this.commands.push(tc);
    const r = applyCommand(this.ctx, this.state, tc);
    this.state = r.state;
    return r.result;
  }
  start() {
    return this.run({ type: "START" }, 0);
  }
  /** Force a shop content for deterministic scenario tests (keeps pool consistent). */
  setShop(ids: (string | null)[]) {
    const s = structuredClone(this.state);
    for (const slot of s.shop) if (slot.championId && !slot.purchased) s.pool[slot.championId]++;
    s.shop = ids.map((id, i) => {
      if (id) s.pool[id]--;
      return { slotIndex: i, championId: id, purchased: false };
    });
    // Re-open opportunities for the forced shop.
    s.opportunities = s.opportunities.filter((o) => o.rollId !== s.rollId);
    for (const slot of s.shop) {
      if (slot.championId && this.ctx.scenario.targetChampionIds.includes(slot.championId)) {
        s.opportunities.push({
          id: `${s.sessionId}:${s.rollId}:${slot.slotIndex}`,
          rollId: s.rollId,
          slotIndex: slot.slotIndex,
          championId: slot.championId,
          status: "OPEN",
          openedAtMs: this.t,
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
        });
      }
    }
    this.state = s;
  }
  setGold(g: number) {
    this.state = { ...this.state, gold: g };
  }
}
