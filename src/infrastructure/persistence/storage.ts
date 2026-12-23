import { DEFAULT_PACK } from "../../data/champions/defaultPack";
import { parsePack } from "../../data/champions/packSchema";
import type { ChampionPack, ScenarioConfig, TimedCommand } from "../../domain/game/types";

const K = {
  active: "rt.activeSession.v1",
  history: "rt.history.v1",
  presets: "rt.presets.v1",
  packs: "rt.packs.v1",
  lastScenario: "rt.lastScenario.v1",
};

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    /* quota or private mode: persistence is best-effort */
    return false;
  }
}

/** Sessions kept on this device; older ones are dropped. */
export const HISTORY_MAX = 20;

const withoutReplay = ({ replay: _r, ...rest }: HistoryEntry): HistoryEntry => rest;

/** Newest first. Replays are most of the bytes: if storage is full, drop them from the oldest sessions first. */
function saveHistory(list: HistoryEntry[]): void {
  const capped = list.slice(0, HISTORY_MAX);
  for (let keep = capped.length; keep >= 0; keep--) {
    if (write(K.history, keep === capped.length ? capped : capped.map((h, i) => (i < keep ? h : withoutReplay(h))))) return;
  }
}

export interface ActiveSessionRecord {
  sessionId: string;
  scenario: ScenarioConfig;
  rulesetVersion: string;
  commands: TimedCommand[];
  clockMs: number;
}

export const storage = {
  loadActive: () => read<ActiveSessionRecord | null>(K.active, null),
  saveActive: (r: ActiveSessionRecord) => write(K.active, r),
  clearActive: () => localStorage.removeItem(K.active),

  loadHistory: () => {
    const h = read<HistoryEntry[]>(K.history, []);
    return Array.isArray(h) ? h.slice(0, HISTORY_MAX) : [];
  },
  pushHistory: (e: HistoryEntry) => saveHistory([e, ...storage.loadHistory()]),

  loadPresets: () => read<Record<string, ScenarioConfig>>(K.presets, {}),
  savePreset: (name: string, s: ScenarioConfig) => write(K.presets, { ...read(K.presets, {}), [name]: s }),
  deletePreset: (name: string) => {
    const p = read<Record<string, ScenarioConfig>>(K.presets, {});
    delete p[name];
    write(K.presets, p);
  },

  loadLastScenario: () => read<ScenarioConfig | null>(K.lastScenario, null),
  saveLastScenario: (s: ScenarioConfig) => write(K.lastScenario, s),

  /** Custom packs are re-validated on load (stored data is untrusted too). */
  loadPacks: (): ChampionPack[] => {
    const raw = read<unknown[]>(K.packs, []);
    const out: ChampionPack[] = [DEFAULT_PACK];
    for (const p of raw) {
      const r = parsePack(p);
      if (r.ok && r.pack.id !== DEFAULT_PACK.id) out.push(r.pack);
    }
    return out;
  },
  savePack: (pack: ChampionPack) => {
    const raw = read<ChampionPack[]>(K.packs, []).filter((p) => p.id !== pack.id);
    write(K.packs, [...raw, pack]);
  },
  deletePack: (id: string) => write(K.packs, read<ChampionPack[]>(K.packs, []).filter((p) => p.id !== id)),
};

export interface HistoryEntry {
  sessionId: string;
  finishedAt: number;
  packId: string;
  targets: string[];
  objectiveCompleted: boolean;
  rolls: number;
  missed: number;
  purchased: number;
  goldSpent: number;
  durationMs: number;
  /** Enough to rebuild the session deterministically for the results screen (absent in older entries). */
  replay?: SavedReplay;
}

export interface SavedReplay {
  scenario: ScenarioConfig;
  rulesetVersion: string;
  commands: TimedCommand[];
}
