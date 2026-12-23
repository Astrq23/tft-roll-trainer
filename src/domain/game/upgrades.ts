import { positionOf, removeFromPosition, unitsOfChampion } from "./inventory";
import type { EngineContext, GameState, StarLevel, UnitInstance } from "./types";

export interface MergeStep {
  keptInstanceId: string;
  consumedInstanceIds: string[];
  fromStar: StarLevel;
  toStar: StarLevel;
}

/**
 * Merge policy (deterministic):
 * - Candidates of the same champion & star are ordered board (cell asc) → bench (slot asc) → unplaced.
 * - The first candidate is kept and promoted; it keeps its position. The next (N-1) are consumed.
 * - If the kept unit is unplaced (only possible for a just-bought unit with no placed peers, which
 *   cannot happen since N>=2), it is placed in the first free bench slot.
 * - Merges cascade (1★→2★→3★).
 * `extra` is an unplaced unit (bought onto a full bench) that participates in merging.
 */
export function mergeAll(
  ctx: EngineContext,
  s: GameState,
  championId: string,
  extra: UnitInstance | null,
): MergeStep[] {
  const steps: MergeStep[] = [];
  const n = ctx.ruleset.copiesPerUpgrade;
  let pending = extra;
  for (let star = 1 as StarLevel; star < ctx.ruleset.maxStar; star = (star + 1) as StarLevel) {
    for (;;) {
      const candidates = unitsOfChampion(s, championId).filter((u) => u.starLevel === star);
      if (pending && pending.starLevel === star) candidates.push(pending);
      if (candidates.length < n) break;
      const [kept, ...rest] = candidates.slice(0, n);
      for (const c of rest) {
        removeFromPosition(s, c.instanceId);
        delete s.units[c.instanceId];
        if (pending && c.instanceId === pending.instanceId) pending = null;
      }
      const promoted: UnitInstance = { ...kept, starLevel: (star + 1) as StarLevel };
      s.units[kept.instanceId] = promoted;
      if (pending && kept.instanceId === pending.instanceId) {
        // Kept unit was the unplaced one: it stays pending at the new star level.
        pending = promoted;
      }
      steps.push({
        keptInstanceId: kept.instanceId,
        consumedInstanceIds: rest.map((r) => r.instanceId),
        fromStar: star,
        toStar: (star + 1) as StarLevel,
      });
    }
  }
  if (pending && !positionOf(s, pending.instanceId)) {
    const free = s.bench.indexOf(null);
    if (free >= 0) {
      s.units[pending.instanceId] = pending;
      s.bench[free] = pending.instanceId;
    } else {
      // Should be unreachable: canPlace() guarantees a merge or a free slot.
      delete s.units[pending.instanceId];
    }
  }
  return steps;
}

/** Whether buying one more 1★ copy would trigger at least one merge. */
export function purchaseWouldMerge(ctx: EngineContext, s: GameState, championId: string): boolean {
  const ones = unitsOfChampion(s, championId).filter((u) => u.starLevel === 1).length;
  return ones + 1 >= ctx.ruleset.copiesPerUpgrade;
}
