import { beforeEach, describe, expect, it } from "vitest";
import { storage } from "../infrastructure/persistence/storage";

// Minimal in-memory localStorage for the node test environment.
const mem = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, String(v)),
    removeItem: (k: string) => void mem.delete(k),
  },
});

const scenario = { packId: "my-test", targetChampionIds: ["ahri"], startingLevel: 7 };

describe("renamed pack ids", () => {
  beforeEach(() => mem.clear());

  it("moves saved history and its replay to the new pack id", () => {
    mem.set(
      "rt.history.v1",
      JSON.stringify([
        { sessionId: "a", packId: "my-test", targets: ["ahri"], replay: { scenario, rulesetVersion: "std-1+my-test@1.0.0", commands: [] } },
        { sessionId: "b", packId: "original-s1", targets: ["x"] },
      ]),
    );
    const [a, b] = storage.loadHistory();
    expect(a.packId).toBe("set19");
    expect(a.replay?.scenario.packId).toBe("set19");
    expect(a.replay?.rulesetVersion).toBe("std-1+set19@1.0.0");
    expect(b.packId).toBe("original-s1");
  });

  it("moves the last setup, presets and an unfinished session", () => {
    mem.set("rt.lastScenario.v1", JSON.stringify(scenario));
    mem.set("rt.presets.v1", JSON.stringify({ mine: scenario }));
    mem.set("rt.activeSession.v1", JSON.stringify({ sessionId: "s", scenario, rulesetVersion: "std-1+my-test@1.0.0", commands: [], clockMs: 0 }));
    expect(storage.loadLastScenario()?.packId).toBe("set19");
    expect(storage.loadPresets().mine.packId).toBe("set19");
    const active = storage.loadActive();
    expect(active?.scenario.packId).toBe("set19");
    expect(active?.rulesetVersion).toBe("std-1+set19@1.0.0");
  });
});
