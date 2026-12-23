import { replay, stateFingerprint } from "../domain/game/engine";
import { ownedCopies } from "../domain/game/inventory";
import { buildShop, initialPool } from "../domain/game/shop";
import { createInitialState } from "../domain/game/engine";
import { Harness, makeCtx } from "./helpers";

describe("game engine", () => {
  it("start creates a 5-slot shop and RUNNING status", () => {
    const h = new Harness(makeCtx());
    expect(h.start()).toEqual({ ok: true });
    expect(h.state.status).toBe("RUNNING");
    expect(h.state.shop).toHaveLength(5);
    expect(h.state.rollId).toBe(1);
  });

  it("roll deducts gold, increments rollId and rollCount", () => {
    const h = new Harness(makeCtx());
    h.start();
    expect(h.run({ type: "ROLL_SHOP" })).toEqual({ ok: true });
    expect(h.state.gold).toBe(48);
    expect(h.state.rollCount).toBe(1);
    expect(h.state.rollId).toBe(2);
  });

  it("cannot roll without gold or past max rolls", () => {
    const h = new Harness(makeCtx({ startingGold: 1 }));
    h.start();
    expect(h.run({ type: "ROLL_SHOP" })).toEqual({ ok: false, reason: "INSUFFICIENT_GOLD" });
    const h2 = new Harness(makeCtx({ maxRolls: 1 }));
    h2.start();
    h2.run({ type: "ROLL_SHOP" });
    expect(h2.run({ type: "ROLL_SHOP" })).toEqual({ ok: false, reason: "MAX_ROLLS_REACHED" });
  });

  it("rejects gameplay before start and after completion", () => {
    const h = new Harness(makeCtx());
    expect(h.run({ type: "ROLL_SHOP" })).toEqual({ ok: false, reason: "SESSION_NOT_RUNNING" });
    h.start();
    h.run({ type: "TIME_UP" });
    expect(h.state.status).toBe("COMPLETED");
    expect(h.run({ type: "ROLL_SHOP" })).toEqual({ ok: false, reason: "SESSION_NOT_RUNNING" });
  });

  it("purchase deducts cost, places unit on bench, cannot re-buy slot", () => {
    const h = new Harness(makeCtx());
    h.start();
    h.setShop(["morwen", "brannik", null, null, null]);
    expect(h.run({ type: "BUY_CHAMPION", slotIndex: 0 })).toEqual({ ok: true });
    expect(h.state.gold).toBe(47);
    expect(h.state.bench.filter(Boolean)).toHaveLength(1);
    expect(h.run({ type: "BUY_CHAMPION", slotIndex: 0 })).toEqual({ ok: false, reason: "SHOP_SLOT_ALREADY_PURCHASED" });
    // failed buy is logged
    expect(h.state.events.at(-1)?.type).toBe("PURCHASE_FAILED");
    expect(h.state.gold).toBe(47);
  });

  it("insufficient gold blocks purchase", () => {
    const h = new Harness(makeCtx());
    h.start();
    h.setShop(["valdis", null, null, null, null]);
    h.setGold(2);
    expect(h.run({ type: "BUY_CHAMPION", slotIndex: 0 })).toEqual({ ok: false, reason: "INSUFFICIENT_GOLD" });
  });

  it("bench full blocks purchase unless it would merge", () => {
    const h = new Harness(makeCtx({ startingGold: 200 }));
    h.start();
    const fill = ["brannik", "sela", "tovric", "mirelle", "okko"];
    for (const id of fill) {
      h.setShop([id, null, null, null, null]);
      h.run({ type: "BUY_CHAMPION", slotIndex: 0 });
    }
    h.setShop(["garran", "pell", "ivra", "dask", null]);
    for (let i = 0; i < 4; i++) h.run({ type: "BUY_CHAMPION", slotIndex: i });
    expect(h.state.bench.every(Boolean)).toBe(true);
    h.setShop(["lumo", null, null, null, null]);
    expect(h.run({ type: "BUY_CHAMPION", slotIndex: 0 })).toEqual({ ok: false, reason: "BENCH_FULL" });

    // 2 copies of brannik → third merges even on a full bench
    const h2 = new Harness(makeCtx({ startingGold: 200 }));
    h2.start();
    h2.setShop(["brannik", "brannik", "sela", "tovric", "mirelle"]);
    for (let i = 0; i < 5; i++) h2.run({ type: "BUY_CHAMPION", slotIndex: i });
    h2.setShop(["okko", "garran", "pell", "ivra", null]);
    for (let i = 0; i < 4; i++) h2.run({ type: "BUY_CHAMPION", slotIndex: i });
    expect(h2.state.bench.every(Boolean)).toBe(true);
    h2.setShop(["brannik", null, null, null, null]);
    expect(h2.run({ type: "BUY_CHAMPION", slotIndex: 0 })).toEqual({ ok: true });
    const b = Object.values(h2.state.units).filter((u) => u.championId === "brannik");
    expect(b).toEqual([expect.objectContaining({ starLevel: 2 })]);
  });

  it("3×1★ → 2★ and 3×2★ → 3★ with cascade", () => {
    const h = new Harness(makeCtx({ startingGold: 500 }));
    h.start();
    for (let i = 0; i < 9; i++) {
      h.setShop(["morwen", null, null, null, null]);
      h.run({ type: "BUY_CHAMPION", slotIndex: 0 });
      if (i === 2) {
        const units = Object.values(h.state.units);
        expect(units).toHaveLength(1);
        expect(units[0].starLevel).toBe(2);
      }
    }
    const units = Object.values(h.state.units);
    expect(units).toHaveLength(1);
    expect(units[0].starLevel).toBe(3);
    expect(ownedCopies(h.ctx, h.state, "morwen")).toBe(9);
  });

  it("merge keeps the board unit's position", () => {
    const h = new Harness(makeCtx());
    h.start();
    h.setShop(["morwen", "morwen", null, null, null]);
    h.run({ type: "BUY_CHAMPION", slotIndex: 0 });
    const first = h.state.bench[0]!;
    h.run({ type: "MOVE_UNIT", instanceId: first, to: { zone: "BOARD", index: 10 } });
    h.run({ type: "BUY_CHAMPION", slotIndex: 1 });
    h.setShop(["morwen", null, null, null, null]);
    h.run({ type: "BUY_CHAMPION", slotIndex: 0 });
    expect(h.state.board[10]).toBe(first);
    expect(h.state.units[first].starLevel).toBe(2);
    expect(h.state.bench.filter(Boolean)).toHaveLength(0);
  });

  it("sell refunds by ruleset and returns copies to pool", () => {
    const h = new Harness(makeCtx());
    h.start();
    h.setShop(["morwen", null, null, null, null]);
    const poolBefore = h.state.pool["morwen"];
    h.run({ type: "BUY_CHAMPION", slotIndex: 0 });
    const id = h.state.bench[0]!;
    h.run({ type: "SELL_UNIT", instanceId: id });
    expect(h.state.gold).toBe(50);
    expect(h.state.pool["morwen"]).toBe(poolBefore + 1);
  });

  it("board capacity is enforced", () => {
    const h = new Harness(makeCtx({ startingLevel: 1 }));
    h.start();
    h.setShop(["brannik", "sela", null, null, null]);
    h.run({ type: "BUY_CHAMPION", slotIndex: 0 });
    h.run({ type: "BUY_CHAMPION", slotIndex: 1 });
    const [a, b] = h.state.bench;
    expect(h.run({ type: "MOVE_UNIT", instanceId: a!, to: { zone: "BOARD", index: 0 } })).toEqual({ ok: true });
    expect(h.run({ type: "MOVE_UNIT", instanceId: b!, to: { zone: "BOARD", index: 1 } })).toEqual({ ok: false, reason: "BOARD_FULL" });
    // swapping with an occupied cell is allowed
    expect(h.run({ type: "MOVE_UNIT", instanceId: b!, to: { zone: "BOARD", index: 0 } })).toEqual({ ok: true });
    expect(h.state.board[0]).toBe(b);
  });

  it("buy XP levels up and changes odds", () => {
    const h = new Harness(makeCtx({ startingLevel: 3 }));
    h.start();
    h.run({ type: "BUY_XP" });
    h.run({ type: "BUY_XP" });
    expect(h.state.level).toBe(4);
    expect(h.state.xp).toBe(2);
  });

  it("lock toggles without changing opportunities", () => {
    const h = new Harness(makeCtx());
    h.start();
    const opps = JSON.stringify(h.state.opportunities);
    h.run({ type: "LOCK_SHOP" });
    expect(h.state.shopLocked).toBe(true);
    expect(JSON.stringify(h.state.opportunities)).toBe(opps);
  });

  it("gold never goes negative", () => {
    const h = new Harness(makeCtx({ startingGold: 5 }));
    h.start();
    for (let i = 0; i < 10; i++) h.run({ type: "ROLL_SHOP" });
    expect(h.state.gold).toBeGreaterThanOrEqual(0);
    expect(h.state.gold).toBe(1);
  });

  it("seeded generation is repeatable and replay reproduces state", () => {
    const a = new Harness(makeCtx());
    a.start();
    for (let i = 0; i < 10; i++) {
      a.run({ type: "ROLL_SHOP" });
      a.run({ type: "BUY_CHAMPION", slotIndex: i % 5 });
    }
    const b = replay(a.ctx, "test", a.commands);
    expect(stateFingerprint(b)).toBe(stateFingerprint(a.state));
    const s1 = new Harness(makeCtx());
    s1.start();
    const s2 = new Harness(makeCtx());
    s2.start();
    expect(s2.state.shop).toEqual(s1.state.shop);
    const c = new Harness(makeCtx({ seed: 999 }));
    c.start();
    expect(c.state.shop).not.toEqual(s1.state.shop);
  });

  it("shop odds follow ruleset (level 1 only 1-cost)", () => {
    const ctx = makeCtx({ startingLevel: 1 });
    const s = createInitialState(ctx, "x");
    s.pool = initialPool(ctx);
    for (let i = 0; i < 50; i++) {
      for (const slot of buildShop(ctx, s)) expect(ctx.champions.get(slot.championId!)!.cost).toBe(1);
    }
  });

  it("shop odds distribution roughly matches at level 8", () => {
    const ctx = makeCtx({ startingLevel: 8 });
    const s = createInitialState(ctx, "x");
    const counts = [0, 0, 0, 0, 0];
    const N = 4000;
    for (let i = 0; i < N; i++) {
      s.pool = initialPool(ctx);
      const [slot] = buildShop(ctx, s);
      counts[ctx.champions.get(slot.championId!)!.cost - 1]++;
    }
    const odds = ctx.ruleset.shopOdds[8];
    counts.forEach((c, i) => expect(Math.abs((c / N) * 100 - odds[i])).toBeLessThan(3));
  });

  it("objective completion ends the session when enabled", () => {
    const h = new Harness(makeCtx({ objective: "FIND", endOnObjective: true }));
    h.start();
    h.setShop(["morwen", null, null, null, null]);
    h.run({ type: "BUY_CHAMPION", slotIndex: 0 });
    expect(h.state.status).toBe("COMPLETED");
    expect(h.state.completionReason).toBe("OBJECTIVE");
  });

  it("pause respects scenario policy", () => {
    const h = new Harness(makeCtx({ pauseEnabled: false }));
    h.start();
    expect(h.run({ type: "PAUSE" })).toEqual({ ok: false, reason: "PAUSE_DISABLED" });
  });
});

describe("unlimited gold", () => {
  it("never reduces gold but still records spending", () => {
    const h = new Harness(makeCtx({ unlimitedGold: true, startingGold: 0 }));
    h.start();
    for (let i = 0; i < 40; i++) expect(h.run({ type: "ROLL_SHOP" }).ok).toBe(true);
    expect(h.state.gold).toBe(0);
    expect(h.state.goldSpentRolls).toBe(40 * h.ctx.ruleset.rollCost);
    expect(h.run({ type: "BUY_XP" }).ok).toBe(true);
  });

  it("is off unless set", () => {
    const h = new Harness(makeCtx({ startingGold: 1 }));
    h.start();
    expect(h.run({ type: "ROLL_SHOP" }).ok).toBe(false);
  });
});
