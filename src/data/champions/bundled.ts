import type { ChampionPack } from "../../domain/game/types";
import { parsePack } from "./packSchema";

/** Pack used by default for new scenarios when it is available. */
export const PREFERRED_PACK_ID = "my-test";

/**
 * Load packs built with `npm run pack` (listed in public/packs/index.json).
 * Each pack is validated like an imported one; invalid or missing packs are skipped.
 */
export async function loadBundledPacks(): Promise<ChampionPack[]> {
  const base = import.meta.env.BASE_URL;
  try {
    const res = await fetch(`${base}packs/index.json`, { cache: "no-cache" });
    if (!res.ok) return [];
    const ids: unknown = await res.json();
    if (!Array.isArray(ids)) return [];
    const packs = await Promise.all(
      ids
        .filter((id): id is string => typeof id === "string" && /^[a-z0-9-_]+$/i.test(id))
        .map(async (id) => {
          try {
            const r = await fetch(`${base}packs/${id}/pack.json`, { cache: "no-cache" });
            if (!r.ok) return null;
            const parsed = parsePack(await r.json());
            if (!parsed.ok) {
              console.warn(`Pack ${id} is invalid:`, parsed.errors);
              return null;
            }
            return parsed.pack;
          } catch {
            return null;
          }
        }),
    );
    return packs.filter((p): p is ChampionPack => !!p);
  } catch {
    return [];
  }
}
