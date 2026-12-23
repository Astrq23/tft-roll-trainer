// Core domain types. Pure TypeScript, no React.

export interface ChampionDef {
  id: string;
  name: string;
  cost: number;
  traits: string[];
  portraitUrl?: string;
  /** Optional wide art for shop cards (falls back to portraitUrl). */
  splashUrl?: string;
  /** Optional higher-resolution splash for large cards; loaded on demand, never preloaded. */
  splashLargeUrl?: string;
  setId: string;
  isEnabled: boolean;
}

export interface ChampionPack {
  id: string;
  name: string;
  version: string;
  champions: ChampionDef[];
  /** Optional per-trait accent colors for UI. */
  traitColors?: Record<string, string>;
  /** Optional per-trait icon URLs for UI. */
  traitIcons?: Record<string, string>;
  /** Optional per-season trait definitions (pack v2). */
  traits?: TraitDef[];
  /** Optional per-season ruleset overrides (pack v2), merged over the base ruleset. */
  rulesetOverrides?: RulesetOverrides;
}

export interface TraitDef {
  name: string;
  color?: string;
  iconUrl?: string;
  breakpoints?: number[];
}

export type RulesetOverrides = Partial<
  Pick<Ruleset, "shopOdds" | "poolSizeByCost" | "rollCost" | "xpCost" | "xpPerPurchase" | "xpToNext" | "benchSize" | "maxLevel" | "boardCapacityByLevel">
>;

export interface Ruleset {
  id: string;
  version: string;
  name: string;
  /** True when numbers are a training approximation (shown in UI). */
  isApproximation: boolean;
  shopSlots: number;
  rollCost: number;
  xpCost: number;
  xpPerPurchase: number;
  minLevel: number;
  maxLevel: number;
  /** XP needed to go from level N to N+1. */
  xpToNext: Record<number, number>;
  /** Percent odds per cost tier [1,2,3,4,5] for each level. */
  shopOdds: Record<number, number[]>;
  /** Copies of each champion in the shared pool, by cost. */
  poolSizeByCost: Record<number, number>;
  benchSize: number;
  boardRows: number;
  boardCols: number;
  boardCapacityByLevel: Record<number, number>;
  copiesPerUpgrade: number;
  maxStar: 1 | 2 | 3;
  /** Gold subtracted from the raw copy value when selling a 2★+ unit of cost > 1. */
  sellPenaltyAboveOneStar: number;
  lockEnabled: boolean;
  /** Analytics: purchases slower than this are flagged DELAYED_PURCHASE. */
  delayedPurchaseThresholdMs: number;
}

export type ObjectiveType = "FIND" | "TWO_STAR" | "THREE_STAR" | "MULTIPLE" | "GOLD_EFFICIENCY";
export type Difficulty = "EASY" | "NORMAL" | "HARD" | "CUSTOM";

export interface ScenarioConfig {
  durationMs: number;
  startingGold: number;
  goldCap?: number;
  startingLevel: number;
  targetChampionIds: string[];
  targetCopies: number;
  objective: ObjectiveType;
  difficulty: Difficulty;
  maxRolls?: number;
  goldBudget?: number;
  /** Gold never runs out: purchases are still counted in the stats but don't reduce gold. */
  unlimitedGold?: boolean;
  buyXpEnabled: boolean;
  pauseEnabled: boolean;
  endOnObjective: boolean;
  /**
   * "Roll n copies" setups (MULTIPLE / THREE_STAR): start with 9 − n copies of each target already
   * fielded (merged into stars), so buying n more reaches 3★. Default true.
   */
  preplaceTargets?: boolean;
  /** Simulate 7 opponents sharing the champion pool (default true). */
  opponentsEnabled?: boolean;
  rulesetId: string;
  packId: string;
  seed: number;
}

export type SessionStatus = "READY" | "RUNNING" | "PAUSED" | "COMPLETED" | "ABORTED";

export interface ShopSlot {
  slotIndex: number;
  championId: string | null;
  purchased: boolean;
}

export type StarLevel = 1 | 2 | 3;
export type Zone = "BENCH" | "BOARD";

export interface UnitInstance {
  instanceId: string;
  championId: string;
  starLevel: StarLevel;
}

export interface Position {
  zone: Zone;
  index: number;
}

export interface ShopRecord {
  rollId: number;
  generatedAtMs: number;
  firstActionAtMs: number | null;
  championIds: (string | null)[];
}

export type OpportunityStatus =
  | "OPEN"
  | "BLOCKED"
  | "PURCHASED"
  | "MISSED"
  | "EXPIRED"
  | "CLOSED_BLOCKED";

export type BlockReason = "INSUFFICIENT_GOLD" | "BENCH_FULL";

export interface Opportunity {
  id: string;
  rollId: number;
  slotIndex: number;
  championId: string;
  status: OpportunityStatus;
  openedAtMs: number;
  closedAtMs: number | null;
  goldAtOpen: number;
  goldBeforeClose: number | null;
  goldAfterClose: number | null;
  blockedReason: BlockReason | null;
  blockedSinceMs: number | null;
  blockedTotalMs: number;
  blockedReasons: BlockReason[];
  everBlocked: boolean;
  delayed: boolean;
  /** Whether the player could afford/hold the target at the moment it closed. */
  purchasableAtClose: boolean | null;
}

export type TrainingEventType =
  | "SESSION_STARTED"
  | "SESSION_PAUSED"
  | "SESSION_RESUMED"
  | "SESSION_COMPLETED"
  | "SESSION_ABORTED"
  | "SHOP_GENERATED"
  | "SHOP_LOCKED"
  | "SHOP_UNLOCKED"
  | "SHOP_REFRESHED"
  | "CHAMPION_PURCHASE_ATTEMPTED"
  | "CHAMPION_PURCHASED"
  | "PURCHASE_FAILED"
  | "CHAMPION_SOLD"
  | "UNIT_MOVED"
  | "CHAMPION_UPGRADED"
  | "XP_PURCHASED"
  | "LEVEL_CHANGED"
  | "OPPORTUNITY_OPENED"
  | "OPPORTUNITY_BLOCKED"
  | "OPPORTUNITY_REOPENED"
  | "OPPORTUNITY_PURCHASED"
  | "OPPORTUNITY_MISSED"
  | "OPPORTUNITY_EXPIRED"
  | "OPPORTUNITY_CLOSED_BLOCKED"
  | "WRONG_PURCHASE"
  | "DELAYED_PURCHASE";

export interface TrainingEvent {
  id: string;
  sessionId: string;
  sequence: number;
  type: TrainingEventType;
  timestamp: number;
  elapsedMs: number;
  rollId?: number;
  championId?: string;
  slotIndex?: number;
  opportunityId?: string;
  goldBefore?: number;
  goldAfter?: number;
  metadata?: Record<string, unknown>;
}

export interface OpponentUnit {
  championId: string;
  star: StarLevel;
}

export interface Opponent {
  id: string;
  name: string;
  /** Champion used as the avatar picture. */
  avatarId: string;
  hp: number;
  level: number;
  /** Trait the bot builds around. */
  trait: string | null;
  board: OpponentUnit[];
  bench: OpponentUnit[];
  /** Hidden shop: these copies are out of the pool too. */
  shop: (string | null)[];
  gold: number;
  rolling: boolean;
  rolls: number;
  /** Session time of the next roll, null when the bot stopped rolling. */
  nextActionMs: number | null;
}

export interface GameState {
  sessionId: string;
  status: SessionStatus;
  completionReason: "TIME_UP" | "OBJECTIVE" | "PLAYER_ENDED" | null;
  gold: number;
  level: number;
  xp: number;
  rollCount: number;
  goldSpentRolls: number;
  goldSpentUnits: number;
  goldSpentXp: number;
  goldFromSales: number;
  shop: ShopSlot[];
  shopLocked: boolean;
  rollId: number;
  units: Record<string, UnitInstance>;
  bench: (string | null)[];
  board: (string | null)[];
  pool: Record<string, number>;
  rng: number;
  nextInstance: number;
  elapsedMs: number;
  shops: ShopRecord[];
  opportunities: Opportunity[];
  events: TrainingEvent[];
  seq: number;
  opponents: Opponent[];
  botRng: number;
  /** Decorative player HP for the scoreboard. */
  playerHp: number;
}

export type GameCommand =
  | { type: "START" }
  | { type: "ROLL_SHOP" }
  | { type: "BUY_CHAMPION"; slotIndex: number }
  | { type: "SELL_UNIT"; instanceId: string }
  | { type: "MOVE_UNIT"; instanceId: string; to: Position }
  | { type: "LOCK_SHOP" }
  | { type: "UNLOCK_SHOP" }
  | { type: "BUY_XP" }
  | { type: "PAUSE" }
  | { type: "RESUME" }
  | { type: "END" }
  | { type: "ABORT" }
  | { type: "TIME_UP" };

/** A command stamped with the session clock. This is what gets recorded for replay. */
export interface TimedCommand {
  cmd: GameCommand;
  elapsedMs: number;
  at: number;
}

export type FailureReason =
  | "SESSION_NOT_RUNNING"
  | "INSUFFICIENT_GOLD"
  | "BENCH_FULL"
  | "BOARD_FULL"
  | "SHOP_SLOT_ALREADY_PURCHASED"
  | "SHOP_SLOT_EMPTY"
  | "INVALID_SLOT"
  | "MAX_ROLLS_REACHED"
  | "GOLD_BUDGET_EXCEEDED"
  | "MAX_LEVEL"
  | "BUY_XP_DISABLED"
  | "UNIT_NOT_FOUND"
  | "INVALID_DESTINATION"
  | "LOCK_DISABLED"
  | "PAUSE_DISABLED"
  | "INVALID_COMMAND";

export type EngineResult = { ok: true } | { ok: false; reason: FailureReason };

export interface EngineContext {
  ruleset: Ruleset;
  scenario: ScenarioConfig;
  champions: Map<string, ChampionDef>;
}
