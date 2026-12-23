import { create } from "zustand";
import { RULESETS, STANDARD_RULESET } from "../../../data/rulesets/standard";
import { buildReport } from "../../../domain/analytics/metrics";
import { applyCommand, createInitialState, replay } from "../../../domain/game/engine";
import type {
  ChampionDef,
  ChampionPack,
  EngineContext,
  EngineResult,
  GameCommand,
  GameState,
  ScenarioConfig,
  TimedCommand,
} from "../../../domain/game/types";
import { storage, type HistoryEntry } from "../../../infrastructure/persistence/storage";
import { preloadImages } from "../../../shared/utils/preloadImages";
import { PREFERRED_PACK_ID, loadBundledPacks } from "../../../data/champions/bundled";

export type Screen = "home" | "setup" | "game" | "results";

/** Monotonic session clock: excludes paused time and never depends on render count. */
class SessionClock {
  private accumulated = 0;
  private runningSince: number | null = null;
  constructor(initialMs = 0) {
    this.accumulated = initialMs;
  }
  start() {
    if (this.runningSince == null) this.runningSince = performance.now();
  }
  stop() {
    if (this.runningSince != null) {
      this.accumulated += performance.now() - this.runningSince;
      this.runningSince = null;
    }
  }
  now(): number {
    return Math.round(this.accumulated + (this.runningSince != null ? performance.now() - this.runningSince : 0));
  }
}

interface SessionStore {
  screen: Screen;
  packs: ChampionPack[];
  ctx: EngineContext | null;
  state: GameState | null;
  commands: TimedCommand[];
  clock: SessionClock;
  restoredNotice: boolean;
  /** Set when results come from a finished session (kept for retry). */
  lastScenario: ScenarioConfig | null;

  go: (s: Screen) => void;
  reloadPacks: () => void;
  packsReady: boolean;
  /** Load packs from public/packs (once, at startup). */
  initPacks: () => Promise<void>;
  /** performance.now() timestamp at which the pre-start countdown ends; null when none is running. */
  countdownEnd: number | null;
  /** Image preload progress for the pack in use (shop art must be ready before rolling). */
  /** `ready`: the images the first shops need are loaded (the rest keep loading in the background). */
  images: { packId: string | null; done: number; total: number; ready: boolean };
  /** Warms the image cache for a pack; with a scenario, its most likely shop art comes first. */
  preloadPack: (packId: string, scenario?: ScenarioConfig | null) => Promise<void>;
  startSession: (scenario: ScenarioConfig, opts?: { countdownMs?: number }) => void;
  /** Ends the countdown (or skips it) and starts the session clock. */
  beginRun: () => void;
  dispatch: (cmd: GameCommand) => EngineResult;
  elapsedNow: () => number;
  tryRestore: () => void;
  dismissRestoreNotice: () => void;
  leaveToHome: () => void;
  /** Rebuilds a saved session from its replay and shows its results. False when it cannot be rebuilt. */
  openHistory: (entry: HistoryEntry) => boolean;
  /** finishedAt of the saved session on the results screen; null for a session just played. */
  resultsFrom: number | null;
}

/** A saved session can be reopened only if its replay was saved with the ruleset still in use. */
export function canOpenHistory(entry: HistoryEntry, packs: ChampionPack[]): boolean {
  const r = entry.replay;
  if (!r || !Array.isArray(r.commands) || !packs.some((p) => p.id === r.scenario.packId)) return false;
  return buildContext(r.scenario, packs).ruleset.version === r.rulesetVersion;
}

export function buildContext(scenario: ScenarioConfig, packs: ChampionPack[]): EngineContext {
  const base = RULESETS[scenario.rulesetId] ?? STANDARD_RULESET;
  const pack = packs.find((p) => p.id === scenario.packId) ?? packs[0];
  // Per-season overrides from the pack; the version string changes too, so old replays
  // recorded with different numbers are detected as incompatible.
  const o = pack.rulesetOverrides;
  // Per-level tables merge level by level, so a pack may override only some levels.
  const ruleset = o
    ? {
        ...base,
        ...o,
        shopOdds: { ...base.shopOdds, ...o.shopOdds },
        poolSizeByCost: { ...base.poolSizeByCost, ...o.poolSizeByCost },
        xpToNext: { ...base.xpToNext, ...o.xpToNext },
        boardCapacityByLevel: { ...base.boardCapacityByLevel, ...o.boardCapacityByLevel },
        version: `${base.version}+${pack.id}@${pack.version}`,
      }
    : base;
  return { ruleset, scenario, champions: new Map(pack.champions.map((c) => [c.id, c])) };
}

function newSessionId(): string {
  return `s-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
}

let persistTimer: number | undefined;
let bundledCache: ChampionPack[] = [];

/** Preferred bundled pack first (it becomes the default), then other bundled packs, then built-in/imported. */
function mergePacks(bundled: ChampionPack[], local: ChampionPack[]): ChampionPack[] {
  const ids = new Set(bundled.map((p) => p.id));
  const ordered = [...bundled].sort((a, b) => Number(b.id === PREFERRED_PACK_ID) - Number(a.id === PREFERRED_PACK_ID));
  return [...ordered, ...local.filter((p) => !ids.has(p.id))];
}

let preloadGen = 0;
/** Shop odds (%) at which a cost tier's art must be loaded before the roll clock starts. */
const ESSENTIAL_ODDS = 10;

/** Scouting phase before the roll clock starts: opponents are visible, the shop is not. */
export const START_COUNTDOWN_MS = 10000;

export const useSession = create<SessionStore>((set, get) => {
  const persist = () => {
    const { ctx, state, commands, clock } = get();
    if (!ctx || !state) return;
    if (state.status === "RUNNING" || state.status === "PAUSED") {
      storage.saveActive({
        sessionId: state.sessionId,
        scenario: ctx.scenario,
        rulesetVersion: ctx.ruleset.version,
        commands,
        clockMs: clock.now(),
      });
    } else {
      storage.clearActive();
    }
  };

  const onFinished = (ctx: EngineContext, s: GameState) => {
    storage.clearActive();
    if (s.status !== "COMPLETED") return;
    const r = buildReport(ctx, s);
    storage.pushHistory({
      sessionId: s.sessionId,
      finishedAt: Date.now(),
      packId: ctx.scenario.packId,
      targets: ctx.scenario.targetChampionIds,
      objectiveCompleted: r.outcome.objectiveCompleted,
      rolls: r.outcome.totalRolls,
      missed: r.opportunities.missed,
      purchased: r.opportunities.purchased,
      goldSpent: r.outcome.goldSpent,
      durationMs: r.outcome.sessionDurationMs,
      replay: { scenario: ctx.scenario, rulesetVersion: ctx.ruleset.version, commands: get().commands },
    });
  };

  return {
    screen: "home",
    packs: storage.loadPacks(),
    ctx: null,
    state: null,
    commands: [],
    clock: new SessionClock(),
    restoredNotice: false,
    resultsFrom: null,
    countdownEnd: null,
    images: { packId: null, done: 0, total: 0, ready: false },
    preloadPack: (packId, scenario) => {
      const pack = get().packs.find((p) => p.id === packId);
      if (!pack) return Promise.resolve();
      const gen = ++preloadGen;
      // Most likely shop cards first: the targets, then costs by their odds at the starting level.
      // Only costs with real odds (and the targets) hold back the start; the rest load meanwhile.
      const sc = scenario?.packId === packId ? scenario : null;
      const odds = sc ? buildContext(sc, get().packs).ruleset.shopOdds[sc.startingLevel] : undefined;
      const targets = new Set(sc?.targetChampionIds ?? []);
      const rank = (c: ChampionDef) => (targets.has(c.id) ? 1000 : (odds?.[c.cost - 1] ?? 0));
      const champs = [...pack.champions].sort((a, b) => rank(b) - rank(a));
      const icons = Object.values(pack.traitIcons ?? {});
      const art = (c: ChampionDef) => [c.splashUrl, c.portraitUrl];
      const essential = new Set(
        [...icons, ...champs.filter((c) => !odds || rank(c) >= ESSENTIAL_ODDS).flatMap(art)].filter((u): u is string => !!u),
      );
      let essentialDone = 0;
      return preloadImages([...icons, ...champs.flatMap(art)], (done, total, url) => {
        // Ignore progress from an older call (another pack or scenario picked in between).
        if (gen !== preloadGen) return;
        if (url && essential.has(url)) essentialDone++;
        set({ images: { packId, done, total, ready: essentialDone >= essential.size || done >= total } });
      });
    },
    lastScenario: storage.loadLastScenario(),

    go: (screen) => set({ screen }),
    packsReady: false,
    reloadPacks: () => set({ packs: mergePacks(bundledCache, storage.loadPacks()) }),
    initPacks: async () => {
      bundledCache = await loadBundledPacks();
      set({ packs: mergePacks(bundledCache, storage.loadPacks()), packsReady: true });
      // Warm the image cache for the default pack while the user is still on the home screen.
      const first = get().lastScenario?.packId ?? get().packs[0]?.id;
      if (first) void get().preloadPack(first, get().lastScenario);
    },

    startSession: (scenario, opts) => {
      const ctx = buildContext(scenario, get().packs);
      const clock = new SessionClock();
      const state = createInitialState(ctx, newSessionId());
      const countdownMs = opts?.countdownMs ?? START_COUNTDOWN_MS;
      storage.saveLastScenario(scenario);
      void get().preloadPack(scenario.packId, scenario);
      set({ ctx, state, commands: [], clock, screen: "game", lastScenario: scenario, restoredNotice: false, countdownEnd: null, resultsFrom: null });
      // The session stays READY (no shop, clock stopped) until the countdown finishes.
      if (countdownMs > 0) set({ countdownEnd: performance.now() + countdownMs });
      else get().dispatch({ type: "START" });
    },

    beginRun: () => {
      if (get().state?.status !== "READY") return;
      set({ countdownEnd: null });
      get().dispatch({ type: "START" });
    },

    elapsedNow: () => get().clock.now(),

    dispatch: (cmd) => {
      const { ctx, state, clock } = get();
      if (!ctx || !state) return { ok: false, reason: "SESSION_NOT_RUNNING" };
      const tc: TimedCommand = { cmd, elapsedMs: clock.now(), at: Date.now() };
      const { state: next, result } = applyCommand(ctx, state, tc);
      if (next === state) return result; // rejected with no state change: not recorded
      const commands = [...get().commands, tc];
      if (next.status === "RUNNING") clock.start();
      else clock.stop();
      set({ state: next, commands });
      if (next.status === "COMPLETED" || next.status === "ABORTED") {
        onFinished(ctx, next);
        set({ screen: next.status === "COMPLETED" ? "results" : "home" });
      } else {
        window.clearTimeout(persistTimer);
        persistTimer = window.setTimeout(persist, 50);
      }
      return result;
    },

    tryRestore: () => {
      const rec = storage.loadActive();
      if (!rec) return;
      const ctx = buildContext(rec.scenario, get().packs);
      if (ctx.ruleset.version !== rec.rulesetVersion) {
        storage.clearActive();
        return;
      }
      const state = replay(ctx, rec.sessionId, rec.commands);
      if (state.status !== "RUNNING" && state.status !== "PAUSED") {
        storage.clearActive();
        return;
      }
      const lastCmdMs = rec.commands.at(-1)?.elapsedMs ?? 0;
      const clock = new SessionClock(Math.max(rec.clockMs, lastCmdMs));
      if (state.status === "RUNNING") clock.start();
      void get().preloadPack(rec.scenario.packId, rec.scenario);
      set({ ctx, state, commands: rec.commands, clock, screen: "game", restoredNotice: true, lastScenario: rec.scenario });
    },

    dismissRestoreNotice: () => set({ restoredNotice: false }),

    openHistory: (entry) => {
      const { packs } = get();
      if (!entry.replay || !canOpenHistory(entry, packs)) return false;
      const { scenario, commands } = entry.replay;
      const ctx = buildContext(scenario, packs);
      const state = replay(ctx, entry.sessionId, commands);
      if (state.status !== "COMPLETED") return false;
      set({ ctx, state, commands, clock: new SessionClock(), screen: "results", resultsFrom: entry.finishedAt, countdownEnd: null });
      window.scrollTo(0, 0);
      return true;
    },

    leaveToHome: () => {
      storage.clearActive();
      set({ screen: "home", ctx: null, state: null, commands: [], countdownEnd: null });
    },
  };
});

// Persist the clock periodically so a reload resumes close to where it was.
if (typeof window !== "undefined") {
  window.setInterval(() => {
    const { ctx, state, commands, clock } = useSession.getState();
    if (ctx && state && state.status === "RUNNING") {
      storage.saveActive({
        sessionId: state.sessionId,
        scenario: ctx.scenario,
        rulesetVersion: ctx.ruleset.version,
        commands,
        clockMs: clock.now(),
      });
    }
  }, 1000);
}
