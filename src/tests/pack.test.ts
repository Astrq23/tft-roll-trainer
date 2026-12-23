import examplePack from "../../public/packs/example-season/pack.json";
import { DEFAULT_PACK } from "../data/champions/defaultPack";
import { parsePack } from "../data/champions/packSchema";
import { buildContext } from "../features/standard-game/store/sessionStore";
import { makeCtx } from "./helpers";

describe("champion pack format", () => {
  it("default pack (v1) is valid", () => {
    expect(parsePack(DEFAULT_PACK).ok).toBe(true);
  });

  it("pack built by scripts/build-pack.mjs (v2) is valid and derives trait lookups", () => {
    const json = structuredClone(examplePack);
    const r = parsePack(json);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.pack.traitColors?.Ironroot).toBe("#7a9a4a");
    expect(r.pack.rulesetOverrides?.poolSizeByCost?.[1]).toBe(29);
  });

  it("rejects undeclared traits and bad odds", () => {
    const base = structuredClone(examplePack);
    const bad = structuredClone(base);
    bad.champions[0].traits = ["Unknown"];
    expect(parsePack(bad).ok).toBe(false);
    const badOdds = structuredClone(base);
    badOdds.rulesetOverrides.shopOdds["7"] = [50, 50, 50, 0, 0];
    expect(parsePack(badOdds).ok).toBe(false);
  });

  it("ruleset overrides are merged per pack with a distinct version", () => {
    const r = parsePack(structuredClone(examplePack));
    if (!r.ok) throw new Error("invalid");
    const ctx = buildContext({ ...makeCtx().scenario, packId: r.pack.id }, [DEFAULT_PACK, r.pack]);
    expect(ctx.ruleset.poolSizeByCost[1]).toBe(29);
    expect(ctx.ruleset.shopOdds[7]).toEqual([19, 30, 35, 15, 1]);
    expect(ctx.ruleset.shopOdds[9]).toEqual(makeCtx().ruleset.shopOdds[9]);
    expect(ctx.ruleset.version).toContain("example-season");
  });
});
