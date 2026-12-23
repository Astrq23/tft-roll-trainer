import { sound, type SoundSlot } from "../../shared/audio/sound";
import { useSession } from "./store/sessionStore";

/**
 * Maps engine events to sound effects. Lives outside React so sounds still fire when the
 * game screen unmounts (e.g. the "end" sound as the results screen opens).
 */
export function installGameSounds() {
  // Browsers only allow audio after a user gesture.
  const unlock = () => sound.unlock();
  window.addEventListener("pointerdown", unlock, { capture: true });
  window.addEventListener("keydown", unlock, { capture: true });

  return useSession.subscribe((s, prev) => {
    const cur = s.state;
    const old = prev.state;
    if (!cur || !old || cur === old || cur.sessionId !== old.sessionId) return;
    const fresh = cur.events.slice(old.events.length);
    if (fresh.length === 0) return;

    const types = new Set(fresh.map((e) => e.type));
    const out: SoundSlot[] = [];

    if (types.has("SESSION_STARTED")) out.push("go");
    if (types.has("SHOP_REFRESHED")) out.push("roll");
    // Star-ups have no sound of their own: a purchase that merges just plays "buy".
    // Level-up replaces the XP sound.
    if (types.has("CHAMPION_PURCHASED")) out.push("buy");
    if (types.has("CHAMPION_SOLD")) out.push("sell");
    if (types.has("LEVEL_CHANGED")) out.push("level_up");
    else if (types.has("XP_PURCHASED")) out.push("buy_xp");
    if (types.has("OPPORTUNITY_OPENED")) out.push("target_seen");
    if (types.has("UNIT_MOVED")) out.push("drop");
    if (types.has("SESSION_COMPLETED")) out.push("end");

    out.forEach((slot, i) => (i === 0 ? sound.play(slot) : window.setTimeout(() => sound.play(slot), i * 70)));
  });
}
