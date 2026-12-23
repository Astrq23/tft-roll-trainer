import { describe, expect, it } from "vitest";
import { initialPool } from "../domain/game/shop";
import { opponentHoldings, OPPONENT_COUNT } from "../domain/game/opponents";
import { replay, stateFingerprint } from "../domain/game/engine";
import type { EngineContext, GameState } from "../domain/game/types";
import { Harness, makeCtx } from "./helpers";

/** Every copy of every champion is somewhere: pool, player units, player shop, or a bot. */
function assertConserved(ctx: EngineContext, s: GameState) {
  const total = initialPool(ctx);
  const seen: Record<string, number> = { ...s.pool };
  const add = (id: string, n: number) => (seen[id] = (seen[id] ?? 0) + n);
  for (const u of Object.values(s.units)) add(u.championId, 3 ** (u.starLevel - 1));
  for (const slot of s.shop) if (slot.championId && !slot.purchased) add(slot.championId, 1);
  for (const [id, n] of Object.entries(opponentHoldings(s))) add(id, n);
  for (const id of Object.keys(total)) expect(seen[id] ?? 0, id).toBe(total[id]);
  for (const n of Object.values(s.pool)) expect(n).toBeGreaterThanOrEqual(0);
}

describe("opponents", () => {
  it("creates 7 bots with a board sized to their level, at or above the player's level", () => {
    const h = new Harness(makeCtx({ startingLevel: 6 }));
    h.start();
    expect(h.state.opponents).toHaveLength(OPPONENT_COUNT);
    for (const op of h.state.opponents) {
      expect(op.level).toBeGreaterThanOrEqual(6);
      expect(op.level).toBeLessThanOrEqual(8);
      expect(op.board.length).toBe(op.level);
      expect(op.bench.length).toBeLessThanOrEqual(9);
      expect(op.shop).toHaveLength(5);
    }
    expect(h.state.opponents.some((o) => o.rolling)).toBe(true);
    assertConserved(h.ctx, h.state);
  });

  it("keeps the shared pool consistent while bots roll over time", () => {
    const h = new Harness(makeCtx({ startingGold: 200 }));
    h.start();
    const rollsBefore = h.state.opponents.reduce((a, o) => a + o.rolls, 0);
    for (let i = 0; i < 40; i++) {
      h.run({ type: i % 5 === 0 ? "BUY_CHAMPION" : "ROLL_SHOP", ...(i % 5 === 0 ? { slotIndex: 0 } : {}) } as never, 700);
      assertConserved(h.ctx, h.state);
    }
    expect(h.state.opponents.reduce((a, o) => a + o.rolls, 0)).toBeGreaterThan(rollsBefore);
  });

  it("is deterministic: replay reproduces bots and pool exactly", () => {
    const h = new Harness(makeCtx());
    h.start();
    for (let i = 0; i < 10; i++) h.run({ type: "ROLL_SHOP" }, 1300);
    const again = replay(h.ctx, "test", h.commands);
    expect(stateFingerprint(again)).toBe(stateFingerprint(h.state));
    expect(again.opponents).toEqual(h.state.opponents);
  });

  it("bots don't change the player's first shop for a seed", () => {
    const a = new Harness(makeCtx({ opponentsEnabled: false }));
    a.start();
    const b = new Harness(makeCtx());
    b.start();
    // Same seed: the player's RNG stream is untouched by bots (only pool contents can differ).
    expect(b.state.rng).toBe(a.state.rng);
  });

  it("can be disabled", () => {
    const h = new Harness(makeCtx({ opponentsEnabled: false }));
    h.start();
    expect(h.state.opponents).toHaveLength(0);
    assertConserved(h.ctx, h.state);
  });
});

describe("pre-placed target copies", () => {
  const owned = (h: Harness, id: string) =>
    Object.values(h.state.units)
      .filter((u) => u.championId === id)
      .map((u) => u.starLevel)
      .sort();

  it("roll 3 copies → starts with 6 copies as two 2★, buying 3 more reaches 3★", () => {
    const h = new Harness(makeCtx({ preplaceTargets: true, objective: "MULTIPLE", targetCopies: 3, opponentsEnabled: false }));
    expect(owned(h, "morwen")).toEqual([2, 2]);
    h.start();
    const boardIds = h.state.board.filter((x): x is string => x != null).map((i) => h.state.units[i].championId);
    expect(boardIds).toHaveLength(h.state.level); // full board
    expect(new Set(boardIds).size).toBe(boardIds.length); // no duplicates
    expect(boardIds.filter((c) => c === "morwen")).toHaveLength(1); // one target on board
    const benchIds = h.state.bench.filter((x): x is string => x != null).map((i) => h.state.units[i].championId);
    expect(benchIds).toEqual(["morwen"]); // the other copy waits on the bench
    for (let i = 0; i < 3; i++) {
      h.setGold(50);
      h.setShop(["morwen", null, null, null, null]);
      expect(h.run({ type: "BUY_CHAMPION", slotIndex: 0 }).ok).toBe(true);
    }
    expect(owned(h, "morwen")).toEqual([3]);
    expect(h.state.status).toBe("RUNNING"); // endOnObjective false in helper
  });

  it("roll 5 copies → one 2★ + one 1★ (4 copies)", () => {
    const h = new Harness(makeCtx({ preplaceTargets: true, objective: "MULTIPLE", targetCopies: 5, opponentsEnabled: false }));
    expect(owned(h, "morwen")).toEqual([1, 2]);
  });

  it("starting copies come out of the shared pool", () => {
    const ctx = makeCtx({ preplaceTargets: true, objective: "MULTIPLE", targetCopies: 3 });
    const h = new Harness(ctx);
    h.start();
    assertConserved(ctx, h.state);
  });

  it("does not apply to FIND / TWO_STAR", () => {
    const h = new Harness(makeCtx({ preplaceTargets: true, objective: "TWO_STAR", opponentsEnabled: false }));
    expect(owned(h, "morwen")).toEqual([]);
  });
});
