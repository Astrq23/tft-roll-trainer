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

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota or private mode: persistence is best-effort */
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

  loadHistory: () => read<HistoryEntry[]>(K.history, []),
  pushHistory: (e: HistoryEntry) => write(K.history, [e, ...read<HistoryEntry[]>(K.history, [])].slice(0, 30)),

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
}
