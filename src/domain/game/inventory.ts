import type { EngineContext, GameState, Position, StarLevel, UnitInstance } from "./types";

export function copiesForStar(star: StarLevel, copiesPerUpgrade = 3): number {
  return copiesPerUpgrade ** (star - 1);
}

export function boardCapacity(ctx: EngineContext, level: number): number {
  return ctx.ruleset.boardCapacityByLevel[level] ?? level;
}

export function boardCount(s: GameState): number {
  return s.board.filter(Boolean).length;
}

export function firstEmptyBench(s: GameState): number {
  return s.bench.findIndex((x) => x === null);
}

export function positionOf(s: GameState, instanceId: string): Position | null {
  const b = s.bench.indexOf(instanceId);
  if (b >= 0) return { zone: "BENCH", index: b };
  const d = s.board.indexOf(instanceId);
  if (d >= 0) return { zone: "BOARD", index: d };
  return null;
}

/** Units of a champion ordered by the deterministic merge policy: board (by cell) → bench (by slot). */
export function unitsOfChampion(s: GameState, championId: string): UnitInstance[] {
  const out: UnitInstance[] = [];
  for (const id of s.board) if (id && s.units[id]?.championId === championId) out.push(s.units[id]);
  for (const id of s.bench) if (id && s.units[id]?.championId === championId) out.push(s.units[id]);
  return out;
}

/** 1★-equivalent copies owned on bench + board. */
export function ownedCopies(ctx: EngineContext, s: GameState, championId: string): number {
  return unitsOfChampion(s, championId).reduce(
    (sum, u) => sum + copiesForStar(u.starLevel, ctx.ruleset.copiesPerUpgrade),
    0,
  );
}

export function sellValue(ctx: EngineContext, championId: string, star: StarLevel): number {
  const cost = ctx.champions.get(championId)?.cost ?? 1;
  const raw = cost * copiesForStar(star, ctx.ruleset.copiesPerUpgrade);
  if (star === 1 || cost <= 1) return raw;
  return raw - ctx.ruleset.sellPenaltyAboveOneStar;
}

export function removeFromPosition(s: GameState, instanceId: string): void {
  const b = s.bench.indexOf(instanceId);
  if (b >= 0) s.bench[b] = null;
  const d = s.board.indexOf(instanceId);
  if (d >= 0) s.board[d] = null;
}
