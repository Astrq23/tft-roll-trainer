export function fmtMs(ms: number | null | undefined): string {
  if (ms == null) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

export function fmtClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function fmtPct(x: number | null | undefined): string {
  return x == null ? "—" : `${(x * 100).toFixed(0)}%`;
}

export function fmtNum(x: number | null | undefined, digits = 1): string {
  return x == null ? "—" : x.toFixed(digits);
}

export const REASON_TEXT: Record<string, string> = {
  SESSION_NOT_RUNNING: "Session is not running",
  INSUFFICIENT_GOLD: "Not enough gold",
  BENCH_FULL: "Bench is full",
  BOARD_FULL: "Board is at max units for your level",
  SHOP_SLOT_ALREADY_PURCHASED: "Already purchased",
  SHOP_SLOT_EMPTY: "Empty slot",
  INVALID_SLOT: "Invalid slot",
  MAX_ROLLS_REACHED: "Roll limit reached",
  GOLD_BUDGET_EXCEEDED: "Roll gold budget exceeded",
  MAX_LEVEL: "Max level reached",
  BUY_XP_DISABLED: "Buying XP is disabled",
  UNIT_NOT_FOUND: "Unit not found",
  INVALID_DESTINATION: "Invalid destination",
  LOCK_DISABLED: "Shop lock is disabled",
  PAUSE_DISABLED: "Pause is disabled",
  INVALID_COMMAND: "Invalid action",
};

export const COST_COLORS: Record<number, string> = {
  1: "#9aa0a8",
  2: "#22b35e",
  3: "#2b8be0",
  4: "#b048e0",
  5: "#f0b92e",
};
