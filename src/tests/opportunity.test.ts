import { buildReport } from "../domain/analytics/metrics";
import { getUpgradePreview } from "../domain/game/selectors";
import { Harness, makeCtx } from "./helpers";

describe("opportunity manager", () => {
  it("target in shop opens an opportunity per slot", () => {
    const h = new Harness(makeCtx());
    h.start();
    h.setShop(["morwen", "morwen", "brannik", null, null]);
    expect(h.state.opportunities.filter((o) => o.status === "OPEN")).toHaveLength(2);
  });

  it("refresh with an open target → MISSED", () => {
    const h = new Harness(makeCtx());
    h.start();
    h.setShop(["morwen", null, null, null, null]);
    h.run({ type: "ROLL_SHOP" });
    const o = h.state.opportunities.find((x) => x.rollId === 1)!;
    expect(o.status).toBe("MISSED");
    expect(o.goldBeforeClose).toBe(50);
    expect(o.goldAfterClose).toBe(48);
  });

  it("buying target → PURCHASED; buying another champ is WRONG_PURCHASE and keeps opp open", () => {
    const h = new Harness(makeCtx());
    h.start();
    h.setShop(["morwen", "brannik", null, null, null]);
    h.run({ type: "BUY_CHAMPION", slotIndex: 1 });
    expect(h.state.events.some((e) => e.type === "WRONG_PURCHASE")).toBe(true);
    expect(h.state.opportunities.find((o) => o.slotIndex === 0)!.status).toBe("OPEN");
    h.run({ type: "BUY_CHAMPION", slotIndex: 0 });
    expect(h.state.opportunities.find((o) => o.slotIndex === 0)!.status).toBe("PURCHASED");
  });

  it("timer end → EXPIRED", () => {
    const h = new Harness(makeCtx());
    h.start();
    h.setShop(["morwen", null, null, null, null]);
    h.run({ type: "TIME_UP" });
    expect(h.state.opportunities[h.state.opportunities.length - 1].status).toBe("EXPIRED");
  });

  it("blocked is not a miss and can reopen", () => {
    const h = new Harness(makeCtx({ startingGold: 10, targetChampionIds: ["valdis"] }));
    h.start();
    h.setShop(["valdis", "brannik", "sela", "tovric", null]);
    h.run({ type: "BUY_CHAMPION", slotIndex: 1 }); // 9 gold
    h.run({ type: "BUY_CHAMPION", slotIndex: 2 }); // 8 gold
    h.run({ type: "BUY_XP" }); // 4 gold → blocked (needs 5)
    const o = () => h.state.opportunities.find((x) => x.championId === "valdis" && x.rollId === h.state.rollId)!;
    expect(o().status).toBe("BLOCKED");
    expect(o().blockedReason).toBe("INSUFFICIENT_GOLD");
    h.run({ type: "SELL_UNIT", instanceId: h.state.bench[0]! }, 500); // 5 gold → reopen
    expect(o().status).toBe("OPEN");
    expect(o().blockedTotalMs).toBe(500);
    h.run({ type: "BUY_CHAMPION", slotIndex: 3 }); // 4 gold → blocked again
    h.run({ type: "ROLL_SHOP" }); // refresh while blocked
    const closed = h.state.opportunities.find((x) => x.championId === "valdis" && x.rollId === 1)!;
    expect(closed.status).toBe("CLOSED_BLOCKED");
    const r = buildReport(h.ctx, h.state);
    expect(r.opportunities.missed).toBe(0);
    expect(r.opportunities.blocked).toBe(1);
  });

  it("no double terminal transition", () => {
    const h = new Harness(makeCtx());
    h.start();
    h.setShop(["morwen", null, null, null, null]);
    h.run({ type: "BUY_CHAMPION", slotIndex: 0 });
    h.run({ type: "ROLL_SHOP" });
    h.run({ type: "TIME_UP" });
    const o = h.state.opportunities.find((x) => x.rollId === 1)!;
    expect(o.status).toBe("PURCHASED");
    const terminalEvents = h.state.events.filter(
      (e) => e.opportunityId === o.id && ["OPPORTUNITY_PURCHASED", "OPPORTUNITY_MISSED", "OPPORTUNITY_EXPIRED"].includes(e.type),
    );
    expect(terminalEvents).toHaveLength(1);
  });

  it("delayed purchase flagged but not a miss", () => {
    const h = new Harness(makeCtx());
    h.start();
    h.setShop(["morwen", null, null, null, null]);
    h.run({ type: "BUY_CHAMPION", slotIndex: 0 }, 5000);
    const r = buildReport(h.ctx, h.state);
    expect(r.opportunities.delayed).toBe(1);
    expect(r.opportunities.missed).toBe(0);
    expect(r.opportunities.purchased).toBe(1);
  });
});

describe("analytics", () => {
  it("miss rate denominator excludes expired/blocked; no division by zero", () => {
    const h = new Harness(makeCtx());
    h.start();
    h.setShop(["brannik", null, null, null, null]);
    h.run({ type: "TIME_UP" });
    const empty = buildReport(h.ctx, h.state);
    expect(empty.opportunities.total).toBe(0);
    expect(empty.opportunities.missRate).toBeNull();
    expect(empty.opportunities.purchaseRate).toBeNull();

    const g = new Harness(makeCtx());
    g.start();
    g.setShop(["morwen", "morwen", null, null, null]);
    g.run({ type: "BUY_CHAMPION", slotIndex: 0 });
    g.run({ type: "ROLL_SHOP" }); // slot 1 missed
    g.setShop(["morwen", null, null, null, null]);
    g.run({ type: "TIME_UP" }); // expired
    const r = buildReport(g.ctx, g.state);
    expect(r.opportunities.total).toBe(3);
    expect(r.opportunities.purchased).toBe(1);
    expect(r.opportunities.missed).toBe(1);
    expect(r.opportunities.expired).toBe(1);
    expect(r.opportunities.missRate).toBe(0.5);
    expect(r.opportunities.missRateDenominator).toBe(2);
    expect(r.opportunities.grouped).toEqual({ total: 2, purchased: 1, missed: 0 });
  });

  it("median/average latency", () => {
    const h = new Harness(makeCtx());
    h.start();
    h.run({ type: "ROLL_SHOP" }, 1000);
    h.run({ type: "ROLL_SHOP" }, 3000);
    h.run({ type: "ROLL_SHOP" }, 2000);
    const r = buildReport(h.ctx, h.state);
    expect(r.timing.shopResponse.samples).toBe(3);
    expect(r.timing.shopResponse.median).toBe(2000);
    expect(r.timing.shopResponse.average).toBe(2000);
    expect(r.timing.shopResponse.best).toBe(1000);
    expect(r.timing.shopResponse.slowest).toBe(3000);
  });
});

describe("upgrade preview", () => {
  // Milestones 0,1,2,3,5,8,9 copies-equivalent owned.
  const cases: Array<[number, { willUpgrade: boolean; star: number; label?: string }]> = [
    [0, { willUpgrade: false, star: 1 }],
    [1, { willUpgrade: false, star: 1, label: "2/3" }],
    [2, { willUpgrade: true, star: 2 }],
    [3, { willUpgrade: false, star: 1, label: "4/9" }],
    [5, { willUpgrade: true, star: 2 }],
    [8, { willUpgrade: true, star: 3 }],
  ];
  for (const [owned, exp] of cases) {
    it(`owned ${owned}`, () => {
      const h = new Harness(makeCtx({ startingGold: 500 }));
      h.start();
      for (let i = 0; i < owned; i++) {
        h.setShop(["morwen", null, null, null, null]);
        h.run({ type: "BUY_CHAMPION", slotIndex: 0 });
      }
      const p = getUpgradePreview(h.ctx, h.state, "morwen");
      expect(p.ownedCopies).toBe(owned);
      expect(p.willUpgrade).toBe(exp.willUpgrade);
      expect(p.resultingStarLevel).toBe(exp.star);
      expect(p.progressLabel).toBe(exp.label);
    });
  }

  it("owned 9 (3★) — no further upgrade", () => {
    const h = new Harness(makeCtx({ startingGold: 500 }));
    h.start();
    for (let i = 0; i < 9; i++) {
      h.setShop(["morwen", null, null, null, null]);
      h.run({ type: "BUY_CHAMPION", slotIndex: 0 });
    }
    const p = getUpgradePreview(h.ctx, h.state, "morwen");
    expect(p.ownedCopies).toBe(9);
    expect(p.currentStarLevel).toBe(3);
    expect(p.willUpgrade).toBe(false);
    // preview must not mutate state
    expect(Object.keys(h.state.units)).toHaveLength(1);
  });
});
