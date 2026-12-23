import { useSyncExternalStore } from "react";
import { sound } from "./sound";

export function useAudioSettings() {
  return useSyncExternalStore(sound.subscribe, sound.getSettings);
}
